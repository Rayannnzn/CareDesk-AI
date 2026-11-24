import { Temporal } from "temporal-polyfill";

/**
 * Times are shown and entered in the clinic's own timezone, whatever timezone the server
 * or the browser is in.
 */

/** A clinic-local `YYYY-MM-DDTHH:MM` value (as an `<input type="datetime-local">` sends it) to a UTC instant. */
export function zonedToUtc(localDateTime: string, timeZone: string): Date {
  const zoned = Temporal.PlainDateTime.from(localDateTime).toZonedDateTime(timeZone);
  return new Date(zoned.epochMilliseconds);
}

/** A UTC instant to the clinic-local `YYYY-MM-DDTHH:MM` value an `<input type="datetime-local">` expects. */
export function toLocalInput(date: Date, timeZone: string): string {
  const zoned = Temporal.Instant.fromEpochMilliseconds(date.getTime()).toZonedDateTimeISO(timeZone);
  return zoned.toPlainDateTime().toString({ smallestUnit: "minute" });
}

const formats = {
  date: { dateStyle: "medium" },
  time: { timeStyle: "short" },
  dateTime: { dateStyle: "medium", timeStyle: "short" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export function formatInZone(date: Date, timeZone: string, style: keyof typeof formats = "dateTime"): string {
  return new Intl.DateTimeFormat("en-US", { ...formats[style], timeZone }).format(date);
}

/** `185` -> `3m 5s`. */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Turns "from" and "to" days (`YYYY-MM-DD`, in the clinic's timezone, both inclusive) into
 * a UTC range. Missing or malformed days leave that side open.
 */
export function dayRangeUtc(from: string, to: string, timeZone: string): { gte?: Date; lt?: Date } {
  return {
    gte: DAY.test(from) ? zonedToUtc(`${from}T00:00`, timeZone) : undefined,
    lt: DAY.test(to)
      ? zonedToUtc(`${Temporal.PlainDate.from(to).add({ days: 1 }).toString()}T00:00`, timeZone)
      : undefined,
  };
}
