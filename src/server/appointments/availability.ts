import { Temporal } from "temporal-polyfill";

import { forClinic } from "@/server/clinic-scope";
import { type BusinessHours, businessHoursSchema, WEEKDAYS } from "@/server/clinics/business-hours";
import { prisma } from "@/server/db";
import { getCalendarProvider } from "@/server/providers";
import type { Interval } from "@/server/providers/types";
import { zonedToUtc } from "@/server/time";

/** Appointments in these statuses hold their slot. Matches the database's overlap rule. */
export const ACTIVE_STATUSES = ["PENDING", "CONFIRMED", "RESCHEDULED"] as const;

export interface SlotRules {
  timeZone: string;
  businessHours: BusinessHours;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
}

function localDay(instant: Date, timeZone: string): Temporal.PlainDate {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime()).toZonedDateTimeISO(timeZone).toPlainDate();
}

/** The clinic-local day (`YYYY-MM-DD`) an instant falls on. */
export function dayOf(instant: Date, timeZone: string): string {
  return localDay(instant, timeZone).toString();
}

/**
 * Start times of every bookable slot on one clinic-local day. Pure: it reads no database
 * and no clock, so the rules can be tested directly.
 */
export function computeSlots(
  rules: SlotRules,
  input: { day: string; durationMinutes: number; now: Date; busy: Interval[] },
): Date[] {
  const day = Temporal.PlainDate.from(input.day);
  const hours = rules.businessHours[WEEKDAYS[day.dayOfWeek - 1]];
  if (!hours) return [];

  const today = localDay(input.now, rules.timeZone);
  if (Temporal.PlainDate.compare(day, today) < 0 || day.since(today).days > rules.maxAdvanceDays) return [];

  const [openHour, openMinute] = hours.open.split(":").map(Number);
  const [closeHour, closeMinute] = hours.close.split(":").map(Number);
  const closing = closeHour * 60 + closeMinute;
  const earliest = input.now.getTime() + rules.minNoticeMinutes * 60_000;

  const slots: Date[] = [];
  for (
    let minute = openHour * 60 + openMinute;
    minute + input.durationMinutes <= closing;
    minute += rules.slotIntervalMinutes
  ) {
    const local = day.toPlainDateTime({ hour: Math.floor(minute / 60), minute: minute % 60 });
    const zoned = local.toZonedDateTime(rules.timeZone);
    // When clocks go forward a local time does not exist. Skip it instead of shifting it.
    if (!zoned.toPlainDateTime().equals(local)) continue;

    const start = zoned.epochMilliseconds;
    const end = start + input.durationMinutes * 60_000;
    if (start < earliest) continue;
    if (input.busy.some((busy) => start < busy.end.getTime() && end > busy.start.getTime())) continue;
    slots.push(new Date(start));
  }
  return slots;
}

export type SlotContext = { rules: SlotRules; durationMinutes: number; busy: Interval[] };
export type SlotContextError = "CLINIC_NOT_FOUND" | "SERVICE_NOT_FOUND" | "CALENDAR_UNAVAILABLE";

/**
 * Loads what `computeSlots` needs for a range of clinic-local days: the clinic's rules,
 * the service's length, and everything already occupying the calendar.
 *
 * If the clinic's calendar cannot be read the answer is CALENDAR_UNAVAILABLE, not "free":
 * offering a slot the clinic has blocked would be worse than offering none.
 */
export async function loadSlotContext(
  clinicId: string,
  input: { serviceId: string; fromDay: string; days: number; ignoreAppointmentId?: string },
): Promise<{ ok: true; context: SlotContext } | { ok: false; reason: SlotContextError }> {
  const clinic = await prisma.clinic.findUnique({
    where: { id: clinicId },
    select: {
      timezone: true,
      businessHours: true,
      slotIntervalMinutes: true,
      minNoticeMinutes: true,
      maxAdvanceDays: true,
      calendarId: true,
    },
  });
  if (!clinic) return { ok: false, reason: "CLINIC_NOT_FOUND" };

  const db = forClinic(clinicId);
  const service = await db.service.findFirst({
    where: { id: input.serviceId, active: true },
    select: { durationMinutes: true },
  });
  if (!service) return { ok: false, reason: "SERVICE_NOT_FOUND" };

  const from = zonedToUtc(`${input.fromDay}T00:00`, clinic.timezone);
  const lastDay = Temporal.PlainDate.from(input.fromDay).add({ days: input.days }).toString();
  const to = zonedToUtc(`${lastDay}T00:00`, clinic.timezone);

  const booked = await db.appointment.findMany({
    where: {
      status: { in: [...ACTIVE_STATUSES] },
      startsAt: { lt: to },
      endsAt: { gt: from },
      ...(input.ignoreAppointmentId ? { id: { not: input.ignoreAppointmentId } } : {}),
    },
    select: { startsAt: true, endsAt: true },
  });

  let external: Interval[] = [];
  if (clinic.calendarId) {
    try {
      external = await getCalendarProvider().getExternalBusy(clinic.calendarId, from, to);
    } catch (error) {
      console.error("[availability] calendar read failed", error instanceof Error ? error.name : "unknown error");
      return { ok: false, reason: "CALENDAR_UNAVAILABLE" };
    }
  }

  // Stored as JSON, so re-check the shape. Unreadable hours mean closed, never open.
  const hours = businessHoursSchema.safeParse(clinic.businessHours);
  return {
    ok: true,
    context: {
      rules: {
        timeZone: clinic.timezone,
        businessHours: hours.success
          ? hours.data
          : { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null },
        slotIntervalMinutes: clinic.slotIntervalMinutes,
        minNoticeMinutes: clinic.minNoticeMinutes,
        maxAdvanceDays: clinic.maxAdvanceDays,
      },
      durationMinutes: service.durationMinutes,
      busy: [...booked.map((row) => ({ start: row.startsAt, end: row.endsAt })), ...external],
    },
  };
}

/** Bookable slots on one clinic-local day. */
export async function getSlotsForDay(
  clinicId: string,
  input: { serviceId: string; day: string; now?: Date; ignoreAppointmentId?: string },
): Promise<{ ok: true; slots: Date[] } | { ok: false; reason: SlotContextError }> {
  const loaded = await loadSlotContext(clinicId, { ...input, fromDay: input.day, days: 1 });
  if (!loaded.ok) return loaded;
  const { rules, durationMinutes, busy } = loaded.context;
  return {
    ok: true,
    slots: computeSlots(rules, { day: input.day, durationMinutes, now: input.now ?? new Date(), busy }),
  };
}

/** The next few bookable slots from a given day onward. Used to offer callers options. */
export async function findNextSlots(
  clinicId: string,
  input: { serviceId: string; fromDay: string; days?: number; limit?: number; now?: Date },
): Promise<{ ok: true; slots: Date[] } | { ok: false; reason: SlotContextError }> {
  const days = input.days ?? 7;
  const limit = input.limit ?? 6;
  const now = input.now ?? new Date();
  const loaded = await loadSlotContext(clinicId, { serviceId: input.serviceId, fromDay: input.fromDay, days });
  if (!loaded.ok) return loaded;

  const { rules, durationMinutes, busy } = loaded.context;
  const slots: Date[] = [];
  let day = Temporal.PlainDate.from(input.fromDay);
  for (let index = 0; index < days && slots.length < limit; index++, day = day.add({ days: 1 })) {
    slots.push(...computeSlots(rules, { day: day.toString(), durationMinutes, now, busy }));
  }
  return { ok: true, slots: slots.slice(0, limit) };
}
