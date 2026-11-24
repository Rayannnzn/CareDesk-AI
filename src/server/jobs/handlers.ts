import type { Job } from "@/generated/prisma/client";
import { type AppointmentMessageKind, appointmentMessage } from "@/server/appointments/messages";
import { customerName } from "@/server/crm/customers";
import { prisma } from "@/server/db";
import { getCalendarProvider, getSmsProvider } from "@/server/providers";

import { type JobHandlers, runDueJobs } from "./queue";
import { createHash } from "node:crypto";

export const JOB_CALENDAR_SYNC = "appointment.calendar";
export const JOB_SMS = "appointment.sms";

/**
 * Google Calendar event IDs may only use the characters 0-9 and a-v. A hash of the
 * appointment ID fits, and gives the same event ID every time, so a retry updates the
 * event instead of creating a second one.
 */
export function calendarEventId(appointmentId: string): string {
  return `cd${createHash("sha256").update(appointmentId).digest("hex").slice(0, 40)}`;
}

function appointmentId(payload: Record<string, unknown>): string {
  if (typeof payload.appointmentId !== "string") throw new Error("Job payload has no appointmentId");
  return payload.appointmentId;
}

// These handlers run outside any request and read by primary key, so they use the
// unscoped client. Every row they touch is reached from the appointment itself.

/** Makes the clinic's calendar match the appointment: write or update the event, or remove it. */
async function syncCalendar(payload: Record<string, unknown>) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId(payload) },
    include: { clinic: true, customer: true, service: true },
  });
  // Nothing to do if the appointment is gone or the clinic has no calendar connected.
  if (!appointment?.clinic.calendarId) return;

  const calendar = getCalendarProvider();
  const eventId = calendarEventId(appointment.id);
  if (appointment.status === "CANCELLED") {
    await calendar.deleteEvent(appointment.clinic.calendarId, eventId);
    return;
  }
  await calendar.upsertEvent(appointment.clinic.calendarId, {
    id: eventId,
    summary: `${appointment.service.name}: ${customerName(appointment.customer)}`,
    description: `Booked by CareDesk AI. Reference ${appointment.id}.`,
    start: appointment.startsAt,
    end: appointment.endsAt,
    timeZone: appointment.clinic.timezone,
  });
  if (appointment.calendarEventId !== eventId) {
    await prisma.appointment.update({ where: { id: appointment.id }, data: { calendarEventId: eventId } });
  }
}

/**
 * Sends the customer one confirmation text. If a send succeeds but the job is retried
 * before it is marked done, the customer can get the same text twice: SMS has no way to
 * prevent that, and a duplicate confirmation is the safer failure.
 */
async function sendAppointmentSms(payload: Record<string, unknown>) {
  const kind = payload.kind as AppointmentMessageKind;
  if (!["booked", "rescheduled", "cancelled"].includes(kind)) throw new Error("Job payload has no valid kind");

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId(payload) },
    include: { clinic: true, customer: true },
  });
  if (!appointment) return;

  const body = appointmentMessage(kind, appointment.clinic.name, appointment.startsAt, appointment.clinic.timezone);
  await getSmsProvider().send(appointment.customer.phone, body);
}

export const jobHandlers: JobHandlers = {
  [JOB_CALENDAR_SYNC]: syncCalendar,
  [JOB_SMS]: sendAppointmentSms,
};

/**
 * When a job has failed for the last time, put it in front of the team as an urgent task
 * (PRD 4.6: a failed message or calendar update is recorded, and must not go unnoticed).
 */
async function surfaceFailure(job: Job) {
  const payload = job.payload as Record<string, unknown>;
  if (typeof payload.appointmentId !== "string") return;
  const appointment = await prisma.appointment.findUnique({
    where: { id: payload.appointmentId },
    select: { clinicId: true, customerId: true },
  });
  if (!appointment) return;

  await prisma.task.create({
    data: {
      clinicId: appointment.clinicId,
      customerId: appointment.customerId,
      source: "BOOKING_FAILED",
      urgent: true,
      title:
        job.type === JOB_SMS
          ? "Confirmation text could not be sent"
          : "Appointment could not be written to the clinic calendar",
      description: `Automatic retries are exhausted. Appointment reference ${payload.appointmentId}.`,
    },
  });
}

/** Runs every due job with the real handlers. Called after requests and by the cron route. */
export function runJobs() {
  return runDueJobs({ handlers: jobHandlers, onGiveUp: surfaceFailure });
}
