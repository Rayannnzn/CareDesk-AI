"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { z } from "zod";

import { forClinic } from "@/server/clinic-scope";
import { toFieldErrors } from "@/server/clinics/schema";
import { findOrCreateCustomer } from "@/server/crm/customers";
import { newLeadFormSchema } from "@/server/crm/schema";
import { getClinic } from "@/server/current-clinic";
import { runJobs } from "@/server/jobs/handlers";
import { requireUser } from "@/server/session";
import { formatInZone } from "@/server/time";
import { type ActionResult, formText, parseId } from "@/server/validation";

import { getSlotsForDay } from "./availability";
import { bookAppointment, cancelAppointment, closeAppointment, rescheduleAppointment } from "./booking";

/** What the team sees when a booking, cancellation or move is refused. */
const FAILURE_MESSAGES: Record<string, string> = {
  CLINIC_NOT_FOUND: "This clinic no longer exists.",
  SERVICE_NOT_FOUND: "Choose an active service.",
  CUSTOMER_NOT_FOUND: "That customer does not belong to this clinic.",
  CALENDAR_UNAVAILABLE: "The clinic's calendar could not be read, so availability is unknown. Try again shortly.",
  SLOT_UNAVAILABLE: "That time is no longer available. Pick another slot.",
  NOT_FOUND: "This appointment no longer exists.",
  NOT_ACTIVE: "This appointment was already cancelled or closed.",
  ALREADY_STARTED: "This appointment has already started.",
  NOT_STARTED: "This appointment has not started yet.",
  TOO_LATE: "It is too late to change this appointment.",
};

function failed(reason: string, field = "form"): ActionResult {
  return { ok: false, errors: { [field]: FAILURE_MESSAGES[reason] ?? "Something went wrong." } };
}

/** Sends the calendar update and the confirmation text once the response has gone out. */
function runFollowUps() {
  after(async () => {
    await runJobs();
  });
  revalidatePath("/dashboard/appointments");
}

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const instantSchema = z.iso.datetime({ message: "Choose a time" }).transform((value) => new Date(value));

/** Free slots for one service on one clinic-local day, for the slot picker. */
export async function getDaySlots(
  clinicIdInput: string,
  serviceIdInput: string,
  dayInput: string,
  ignoreAppointmentIdInput?: string,
): Promise<{ ok: true; slots: Array<{ startsAt: string; label: string }> } | { ok: false; message: string }> {
  await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const day = daySchema.safeParse(dayInput);
  if (!day.success) return { ok: false, message: "Choose a day." };

  const result = await getSlotsForDay(clinic.id, {
    serviceId: parseId(serviceIdInput),
    day: day.data,
    ignoreAppointmentId: ignoreAppointmentIdInput === undefined ? undefined : parseId(ignoreAppointmentIdInput),
  });
  if (!result.ok) return { ok: false, message: FAILURE_MESSAGES[result.reason] };
  return {
    ok: true,
    slots: result.slots.map((slot) => ({
      startsAt: slot.toISOString(),
      label: formatInZone(slot, clinic.timezone, "time"),
    })),
  };
}

const bookingFormSchema = newLeadFormSchema.omit({ notes: true }).extend({
  serviceId: z.string().min(1, "Choose a service").max(64),
  startsAt: instantSchema,
});

/** Books an appointment from the dashboard. The customer is matched by phone number, or created. */
export async function bookForCustomer(clinicIdInput: string, form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));

  const parsed = bookingFormSchema.safeParse({
    firstName: formText(form, "firstName"),
    lastName: formText(form, "lastName"),
    phone: formText(form, "phone"),
    serviceId: formText(form, "serviceId"),
    startsAt: formText(form, "startsAt"),
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  const customer = await findOrCreateCustomer(forClinic(clinic.id), clinic.id, parsed.data);
  const result = await bookAppointment({
    clinicId: clinic.id,
    customerId: customer.id,
    serviceId: parsed.data.serviceId,
    startsAt: parsed.data.startsAt,
    actor: { type: "user", id: user.id },
  });
  if (!result.ok) return failed(result.reason, result.reason === "SLOT_UNAVAILABLE" ? "startsAt" : "form");

  runFollowUps();
  return { ok: true };
}

/** The internal team may cancel or move an appointment inside the clinic's notice period. */
export async function cancelByTeam(clinicIdInput: string, appointmentIdInput: string): Promise<ActionResult> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const result = await cancelAppointment({
    clinicId: clinic.id,
    appointmentId: parseId(appointmentIdInput),
    enforceNotice: false,
    actor: { type: "user", id: user.id },
  });
  if (!result.ok) return failed(result.reason);

  runFollowUps();
  return { ok: true };
}

export async function rescheduleByTeam(
  clinicIdInput: string,
  appointmentIdInput: string,
  form: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const startsAt = instantSchema.safeParse(formText(form, "startsAt"));
  if (!startsAt.success) return { ok: false, errors: { startsAt: "Choose a time" } };

  const result = await rescheduleAppointment({
    clinicId: clinic.id,
    appointmentId: parseId(appointmentIdInput),
    startsAt: startsAt.data,
    enforceNotice: false,
    actor: { type: "user", id: user.id },
  });
  if (!result.ok) return failed(result.reason, result.reason === "SLOT_UNAVAILABLE" ? "startsAt" : "form");

  runFollowUps();
  return { ok: true };
}

export async function closeByTeam(
  clinicIdInput: string,
  appointmentIdInput: string,
  outcomeInput: string,
): Promise<ActionResult> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const result = await closeAppointment({
    clinicId: clinic.id,
    appointmentId: parseId(appointmentIdInput),
    outcome: z.enum(["COMPLETED", "NO_SHOW"]).parse(outcomeInput),
    actor: { type: "user", id: user.id },
  });
  if (!result.ok) return failed(result.reason);

  revalidatePath("/dashboard/appointments");
  return { ok: true };
}
