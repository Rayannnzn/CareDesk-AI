import { z } from "zod";

import { dayOf } from "@/server/appointments/availability";
import { type BusinessHours, businessHoursSchema, WEEKDAYS } from "@/server/clinics/business-hours";
import { timezoneLabel } from "@/server/clinics/schema";
import { prisma } from "@/server/db";
import { formatUsPhone, normalizeUsPhone } from "@/server/phone";

/**
 * Answers Retell's inbound-call webhook, which fires before the AI picks up. It hands the
 * agent this clinic's facts as dynamic variables, so one agent prompt serves every clinic.
 * A number that is not linked to an active clinic is declined.
 */

const inboundSchema = z.object({
  call_inbound: z.object({
    agent_id: z.string().nullish(),
    from_number: z.string().nullish(),
    to_number: z.string().nullish(),
  }),
});

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "09:00" -> "9:00 AM". */
function spokenClock(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export function describeHours(hours: BusinessHours): string {
  return WEEKDAYS.map((day, index) => {
    const period = hours[day];
    return `${DAY_NAMES[index]}: ${period ? `${spokenClock(period.open)} to ${spokenClock(period.close)}` : "closed"}`;
  }).join("; ");
}

const REJECT = { call_inbound: { reject: true } } as const;

export async function inboundResponse(body: unknown) {
  const parsed = inboundSchema.safeParse(body);
  if (!parsed.success) return REJECT;
  const { agent_id, to_number } = parsed.data.call_inbound;

  const dialled = normalizeUsPhone(to_number ?? "");
  const clinic =
    (dialled ? await prisma.clinic.findUnique({ where: { retellPhoneNumber: dialled } }) : null) ??
    (agent_id ? await prisma.clinic.findUnique({ where: { retellAgentId: agent_id } }) : null);
  if (!clinic?.active) return REJECT;

  const services = await prisma.service.findMany({
    where: { clinicId: clinic.id, active: true },
    select: { name: true, durationMinutes: true },
    orderBy: { name: "asc" },
  });
  const hours = businessHoursSchema.safeParse(clinic.businessHours);
  const now = new Date();

  return {
    call_inbound: {
      // Retell requires every dynamic variable to be a string.
      dynamic_variables: {
        clinic_name: clinic.name,
        clinic_address: clinic.address ?? "",
        clinic_phone: clinic.phone ? formatUsPhone(clinic.phone) : "",
        clinic_timezone: `${timezoneLabel(clinic.timezone)} time`,
        today: dayOf(now, clinic.timezone),
        current_date: new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: clinic.timezone }).format(now),
        current_time: new Intl.DateTimeFormat("en-US", { timeStyle: "short", timeZone: clinic.timezone }).format(now),
        opening_hours: hours.success ? describeHours(hours.data) : "",
        services: services.map((service) => `${service.name} (${service.durationMinutes} minutes)`).join(", "),
        clinic_instructions: clinic.instructions ?? "",
        // Sent up front, so the agent can read it out even if a later tool call fails.
        emergency_script: clinic.emergencyScript ?? "",
        emergency_number: clinic.emergencyNumber ?? clinic.transferNumber ?? "",
        transfer_number: clinic.transferNumber ?? "",
        fallback_number: clinic.fallbackNumber ?? clinic.transferNumber ?? "",
      },
    },
  };
}
