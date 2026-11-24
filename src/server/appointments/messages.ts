export type AppointmentMessageKind = "booked" | "rescheduled" | "cancelled";

/**
 * The confirmation text sent to the customer. It carries only the clinic name, date and
 * time: no service, no health details (PRD 4.6).
 */
export function appointmentMessage(
  kind: AppointmentMessageKind,
  clinicName: string,
  startsAt: Date,
  timeZone: string,
): string {
  // Built from two parts so the wording does not depend on how a runtime joins date and time.
  const date = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone });
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  const when = `${date.format(startsAt)} at ${time.format(startsAt)}`;

  if (kind === "booked") return `${clinicName}: your appointment is booked for ${when}.`;
  if (kind === "rescheduled") return `${clinicName}: your appointment has been moved to ${when}.`;
  return `${clinicName}: your appointment on ${when} has been cancelled.`;
}
