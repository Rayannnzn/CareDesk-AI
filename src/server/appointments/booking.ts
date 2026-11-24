import { type Appointment, Prisma } from "@/generated/prisma/client";
import { type Actor, audit } from "@/server/audit";
import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { JOB_CALENDAR_SYNC, JOB_SMS } from "@/server/jobs/handlers";
import { enqueue } from "@/server/jobs/queue";

import { ACTIVE_STATUSES, computeSlots, dayOf, loadSlotContext, type SlotContextError } from "./availability";
import type { AppointmentMessageKind } from "./messages";

// Booking, cancelling and rescheduling, for the dashboard and for the AI's tools alike.
// Each function returns a plain result the caller can act on: nothing is reported as
// done unless the appointment row was really written (PRD 4.3, 4.6).

export type BookingFailure =
  | SlotContextError
  | "CUSTOMER_NOT_FOUND"
  /** Outside opening hours or the booking rules, or already taken. */
  | "SLOT_UNAVAILABLE";

export type ChangeFailure =
  | "NOT_FOUND"
  /** Already cancelled, completed or marked as a no-show. */
  | "NOT_ACTIVE"
  | "ALREADY_STARTED"
  /** Inside the clinic's minimum notice period for cancelling or moving. */
  | "TOO_LATE";

type Result<T, Reason> = ({ ok: true } & T) | { ok: false; reason: Reason };

/** True when the database refused the write because the slot overlaps another appointment. */
function isOverlap(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  // Postgres reports an exclusion violation as 23P01. Prisma passes the driver's error through in `meta`.
  return JSON.stringify(error.meta ?? {}).includes("Appointment_no_overlap");
}

function isActive(status: Appointment["status"]): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(status);
}

/** Queues the calendar update and the confirmation text. Runs inside the booking transaction. */
async function queueFollowUps(tx: Parameters<typeof enqueue>[0], appointmentId: string, kind: AppointmentMessageKind) {
  await enqueue(tx, JOB_CALENDAR_SYNC, { appointmentId });
  await enqueue(tx, JOB_SMS, { appointmentId, kind });
}

/** Checks the requested start is a real, free slot under the clinic's rules, as of now. */
async function checkSlot(
  clinicId: string,
  input: { serviceId: string; startsAt: Date; now: Date; ignoreAppointmentId?: string },
): Promise<Result<{ endsAt: Date }, SlotContextError | "SLOT_UNAVAILABLE">> {
  const loaded = await loadSlotContext(clinicId, {
    serviceId: input.serviceId,
    // The clinic's timezone is needed to know which local day the instant falls on.
    fromDay: dayOf(input.startsAt, await clinicTimeZone(clinicId)),
    days: 1,
    ignoreAppointmentId: input.ignoreAppointmentId,
  });
  if (!loaded.ok) return loaded;

  const { rules, durationMinutes, busy } = loaded.context;
  const slots = computeSlots(rules, {
    day: dayOf(input.startsAt, rules.timeZone),
    durationMinutes,
    now: input.now,
    busy,
  });
  if (!slots.some((slot) => slot.getTime() === input.startsAt.getTime())) {
    return { ok: false, reason: "SLOT_UNAVAILABLE" };
  }
  return { ok: true, endsAt: new Date(input.startsAt.getTime() + durationMinutes * 60_000) };
}

async function clinicTimeZone(clinicId: string): Promise<string> {
  const clinic = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { timezone: true } });
  // An unknown clinic is reported by `loadSlotContext`. UTC only keeps this lookup total.
  return clinic?.timezone ?? "UTC";
}

export async function bookAppointment(input: {
  clinicId: string;
  customerId: string;
  serviceId: string;
  startsAt: Date;
  callId?: string;
  actor: Actor;
  now?: Date;
}): Promise<Result<{ appointment: Appointment }, BookingFailure>> {
  const db = forClinic(input.clinicId);
  if (!(await db.customer.count({ where: { id: input.customerId } }))) {
    return { ok: false, reason: "CUSTOMER_NOT_FOUND" };
  }

  // Availability is checked again here, at the moment of booking, not trusted from an earlier lookup.
  const slot = await checkSlot(input.clinicId, {
    serviceId: input.serviceId,
    startsAt: input.startsAt,
    now: input.now ?? new Date(),
  });
  if (!slot.ok) return slot;

  let appointment: Appointment;
  try {
    appointment = await db.$transaction(async (tx) => {
      const created = await tx.appointment.create({
        data: {
          clinicId: input.clinicId,
          customerId: input.customerId,
          serviceId: input.serviceId,
          callId: input.callId,
          startsAt: input.startsAt,
          endsAt: slot.endsAt,
        },
      });
      await queueFollowUps(tx, created.id, "booked");
      return created;
    });
  } catch (error) {
    // Someone else took the slot between the check and the write. The database decides.
    if (isOverlap(error)) return { ok: false, reason: "SLOT_UNAVAILABLE" };
    throw error;
  }

  await audit({
    actor: input.actor,
    action: "appointment.booked",
    clinicId: input.clinicId,
    entityType: "Appointment",
    entityId: appointment.id,
  });
  return { ok: true, appointment };
}

/** Loads an appointment that can still be changed, applying the clinic's notice period if asked. */
async function loadChangeable(input: {
  clinicId: string;
  appointmentId: string;
  /** The AI must respect the clinic's notice period. The internal team may override it. */
  enforceNotice: boolean;
  now: Date;
}): Promise<Result<{ appointment: Appointment }, ChangeFailure>> {
  const appointment = await forClinic(input.clinicId).appointment.findUnique({ where: { id: input.appointmentId } });
  if (!appointment) return { ok: false, reason: "NOT_FOUND" };
  if (!isActive(appointment.status)) return { ok: false, reason: "NOT_ACTIVE" };
  if (appointment.startsAt <= input.now) return { ok: false, reason: "ALREADY_STARTED" };

  if (input.enforceNotice) {
    const clinic = await prisma.clinic.findUniqueOrThrow({
      where: { id: input.clinicId },
      select: { cancellationNoticeMinutes: true },
    });
    const deadline = appointment.startsAt.getTime() - clinic.cancellationNoticeMinutes * 60_000;
    if (input.now.getTime() > deadline) return { ok: false, reason: "TOO_LATE" };
  }
  return { ok: true, appointment };
}

export async function cancelAppointment(input: {
  clinicId: string;
  appointmentId: string;
  enforceNotice: boolean;
  actor: Actor;
  now?: Date;
}): Promise<Result<{ appointment: Appointment }, ChangeFailure>> {
  const loaded = await loadChangeable({ ...input, now: input.now ?? new Date() });
  if (!loaded.ok) return loaded;

  const appointment = await forClinic(input.clinicId).$transaction(async (tx) => {
    const updated = await tx.appointment.update({
      where: { id: input.appointmentId },
      data: { status: "CANCELLED" },
    });
    await queueFollowUps(tx, updated.id, "cancelled");
    return updated;
  });

  await audit({
    actor: input.actor,
    action: "appointment.cancelled",
    clinicId: input.clinicId,
    entityType: "Appointment",
    entityId: appointment.id,
  });
  return { ok: true, appointment };
}

export async function rescheduleAppointment(input: {
  clinicId: string;
  appointmentId: string;
  startsAt: Date;
  enforceNotice: boolean;
  actor: Actor;
  now?: Date;
}): Promise<Result<{ appointment: Appointment }, ChangeFailure | SlotContextError | "SLOT_UNAVAILABLE">> {
  const now = input.now ?? new Date();
  const loaded = await loadChangeable({ ...input, now });
  if (!loaded.ok) return loaded;

  // The appointment's own current time does not block its new time.
  const slot = await checkSlot(input.clinicId, {
    serviceId: loaded.appointment.serviceId,
    startsAt: input.startsAt,
    now,
    ignoreAppointmentId: input.appointmentId,
  });
  if (!slot.ok) return slot;

  let appointment: Appointment;
  try {
    appointment = await forClinic(input.clinicId).$transaction(async (tx) => {
      const updated = await tx.appointment.update({
        where: { id: input.appointmentId },
        data: { startsAt: input.startsAt, endsAt: slot.endsAt, status: "RESCHEDULED" },
      });
      await queueFollowUps(tx, updated.id, "rescheduled");
      return updated;
    });
  } catch (error) {
    if (isOverlap(error)) return { ok: false, reason: "SLOT_UNAVAILABLE" };
    throw error;
  }

  await audit({
    actor: input.actor,
    action: "appointment.rescheduled",
    clinicId: input.clinicId,
    entityType: "Appointment",
    entityId: appointment.id,
  });
  return { ok: true, appointment };
}

/** Records how a past appointment turned out. For the internal team only. */
export async function closeAppointment(input: {
  clinicId: string;
  appointmentId: string;
  outcome: "COMPLETED" | "NO_SHOW";
  actor: Actor;
  now?: Date;
}): Promise<Result<{ appointment: Appointment }, "NOT_FOUND" | "NOT_ACTIVE" | "NOT_STARTED">> {
  const db = forClinic(input.clinicId);
  const current = await db.appointment.findUnique({ where: { id: input.appointmentId } });
  if (!current) return { ok: false, reason: "NOT_FOUND" };
  if (!isActive(current.status)) return { ok: false, reason: "NOT_ACTIVE" };
  if (current.startsAt > (input.now ?? new Date())) return { ok: false, reason: "NOT_STARTED" };

  const appointment = await db.appointment.update({
    where: { id: input.appointmentId },
    data: { status: input.outcome },
  });
  await audit({
    actor: input.actor,
    action: input.outcome === "COMPLETED" ? "appointment.completed" : "appointment.no_show",
    clinicId: input.clinicId,
    entityType: "Appointment",
    entityId: appointment.id,
  });
  return { ok: true, appointment };
}
