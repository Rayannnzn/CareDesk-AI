import { Prisma } from "@/generated/prisma/client";
import { audit } from "@/server/audit";
import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { JOB_CALENDAR_SYNC, JOB_SMS } from "@/server/jobs/handlers";
import { enqueue } from "@/server/jobs/queue";
import { getCalendarProvider } from "@/server/providers";
import type { CalendarEventChange } from "@/server/providers/types";

import { ACTIVE_STATUSES } from "./availability";

/**
 * Clinic staff do not log into the platform: their Google Calendar is where they see and
 * change appointments (PRD 4.6). This picks up what they did to platform-created events
 * and applies it to the appointment, so the AI never works from a stale schedule.
 *
 * - Event deleted: the appointment is cancelled and the customer is texted.
 * - Event moved: the appointment moves and the customer is texted. If the new time
 *   clashes with another appointment, nothing moves: the calendar event is put back and
 *   the team gets an urgent task.
 */

const ACTOR = { type: "system" } as const;

function isOverlap(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    JSON.stringify(error.meta ?? {}).includes("Appointment_no_overlap")
  );
}

async function applyChange(clinicId: string, change: CalendarEventChange): Promise<"applied" | "ignored"> {
  const db = forClinic(clinicId);
  const appointment = await db.appointment.findFirst({ where: { calendarEventId: change.eventId } });
  // Not one of ours, or already cancelled or closed: nothing to keep in step.
  if (!appointment || !(ACTIVE_STATUSES as readonly string[]).includes(appointment.status)) return "ignored";

  if (change.deleted) {
    await db.$transaction(async (tx) => {
      await tx.appointment.update({ where: { id: appointment.id }, data: { status: "CANCELLED" } });
      await enqueue(tx, JOB_SMS, { appointmentId: appointment.id, kind: "cancelled" });
    });
    await audit({
      actor: ACTOR,
      action: "appointment.cancelled_in_calendar",
      clinicId,
      entityType: "Appointment",
      entityId: appointment.id,
    });
    return "applied";
  }

  // The platform's own writes come back through this feed. They already match.
  if (
    change.start.getTime() === appointment.startsAt.getTime() &&
    change.end.getTime() === appointment.endsAt.getTime()
  ) {
    return "ignored";
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.appointment.update({
        where: { id: appointment.id },
        data: { startsAt: change.start, endsAt: change.end, status: "RESCHEDULED" },
      });
      await enqueue(tx, JOB_SMS, { appointmentId: appointment.id, kind: "rescheduled" });
    });
  } catch (error) {
    if (!isOverlap(error)) throw error;
    // The platform's time stands. Put the calendar event back and tell the team.
    await enqueue(prisma, JOB_CALENDAR_SYNC, { appointmentId: appointment.id });
    await db.task.create({
      data: {
        clinicId,
        customerId: appointment.customerId,
        source: "BOOKING_FAILED",
        urgent: true,
        title: "Calendar change clashes with another appointment",
        description:
          "The clinic moved an appointment in its calendar to a time that is already booked. " +
          `The appointment was left at its original time. Reference ${appointment.id}.`,
      },
    });
    return "ignored";
  }
  await audit({
    actor: ACTOR,
    action: "appointment.moved_in_calendar",
    clinicId,
    entityType: "Appointment",
    entityId: appointment.id,
  });
  return "applied";
}

/** Applies one clinic's calendar changes since the last pull. */
export async function pullCalendarChanges(clinicId: string): Promise<{ applied: number }> {
  const clinic = await prisma.clinic.findUnique({
    where: { id: clinicId },
    select: { calendarId: true, calendarSyncToken: true },
  });
  if (!clinic?.calendarId) return { applied: 0 };

  const { changes, nextSyncToken } = await getCalendarProvider().listPlatformEventChanges(
    clinic.calendarId,
    clinic.calendarSyncToken,
  );
  let applied = 0;
  for (const change of changes) {
    if ((await applyChange(clinicId, change)) === "applied") applied++;
  }
  // Saved only after every change is applied, so a failure part-way is retried from the same point.
  await prisma.clinic.update({ where: { id: clinicId }, data: { calendarSyncToken: nextSyncToken } });
  return { applied };
}

/** Pulls every connected clinic's calendar. One clinic's failure does not stop the others. */
export async function pullAllCalendars(): Promise<{ clinics: number; applied: number; failed: number }> {
  const clinics = await prisma.clinic.findMany({ where: { calendarId: { not: null } }, select: { id: true } });
  const result = { clinics: clinics.length, applied: 0, failed: 0 };
  for (const clinic of clinics) {
    try {
      result.applied += (await pullCalendarChanges(clinic.id)).applied;
    } catch (error) {
      result.failed++;
      console.error("[calendar] pull failed", error instanceof Error ? error.name : "unknown error");
    }
  }
  return result;
}
