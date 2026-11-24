import { describe, expect, it } from "vitest";

import { dayRangeUtc, formatDuration, formatInZone, toLocalInput, zonedToUtc } from "@/server/time";

describe("clinic timezone conversion", () => {
  it("converts clinic-local time to UTC in winter and in summer", () => {
    expect(zonedToUtc("2026-01-15T09:00", "America/New_York").toISOString()).toBe("2026-01-15T14:00:00.000Z");
    expect(zonedToUtc("2026-07-15T09:00", "America/New_York").toISOString()).toBe("2026-07-15T13:00:00.000Z");
  });

  it("handles a clinic with no daylight saving", () => {
    expect(zonedToUtc("2026-07-15T09:00", "America/Phoenix").toISOString()).toBe("2026-07-15T16:00:00.000Z");
  });

  it("round-trips through the datetime-local format", () => {
    const instant = new Date("2026-03-08T18:30:00.000Z");
    const local = toLocalInput(instant, "America/Los_Angeles");
    expect(local).toBe("2026-03-08T11:30");
    expect(zonedToUtc(local, "America/Los_Angeles").getTime()).toBe(instant.getTime());
  });

  it("formats in the clinic's timezone, not the server's", () => {
    expect(formatInZone(new Date("2026-01-15T14:00:00.000Z"), "America/New_York", "time")).toBe("9:00 AM");
  });
});

describe("formatDuration", () => {
  it("formats seconds", () => {
    expect(formatDuration(185)).toBe("3m 5s");
    expect(formatDuration(12)).toBe("12s");
  });
});

describe("dayRangeUtc", () => {
  it("covers whole clinic-local days, including the last one", () => {
    const range = dayRangeUtc("2026-01-15", "2026-01-16", "America/New_York");
    expect(range.gte?.toISOString()).toBe("2026-01-15T05:00:00.000Z");
    expect(range.lt?.toISOString()).toBe("2026-01-17T05:00:00.000Z");
  });

  it("leaves a side open when the day is missing or malformed", () => {
    expect(dayRangeUtc("", "not-a-date", "America/New_York")).toEqual({ gte: undefined, lt: undefined });
  });
});
