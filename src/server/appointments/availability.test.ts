import { describe, expect, it } from "vitest";

import { computeSlots, type SlotRules } from "@/server/appointments/availability";

const weekday = { open: "09:00", close: "17:00" };
const rules: SlotRules = {
  timeZone: "America/New_York",
  businessHours: { mon: weekday, tue: weekday, wed: weekday, thu: weekday, fri: weekday, sat: null, sun: null },
  slotIntervalMinutes: 30,
  minNoticeMinutes: 60,
  maxAdvanceDays: 60,
};

// 2030-01-07 is a Monday. In January New York is five hours behind UTC.
const MONDAY = "2030-01-07";
const now = new Date("2030-01-01T12:00:00Z");
const iso = (slots: Date[]) => slots.map((slot) => slot.toISOString());

describe("computeSlots", () => {
  it("offers every slot inside opening hours", () => {
    const slots = computeSlots(rules, { day: MONDAY, durationMinutes: 30, now, busy: [] });
    expect(slots).toHaveLength(16);
    expect(slots[0].toISOString()).toBe("2030-01-07T14:00:00.000Z"); // 09:00 local
    expect(slots.at(-1)?.toISOString()).toBe("2030-01-07T21:30:00.000Z"); // 16:30 local
  });

  it("never lets an appointment run past closing time", () => {
    const slots = computeSlots(rules, { day: MONDAY, durationMinutes: 60, now, busy: [] });
    expect(slots.at(-1)?.toISOString()).toBe("2030-01-07T21:00:00.000Z"); // 16:00 local, ends 17:00
  });

  it("leaves out slots that overlap something already booked", () => {
    const busy = [{ start: new Date("2030-01-07T15:00:00Z"), end: new Date("2030-01-07T16:00:00Z") }];
    const half = iso(computeSlots(rules, { day: MONDAY, durationMinutes: 30, now, busy }));
    expect(half).not.toContain("2030-01-07T15:00:00.000Z");
    expect(half).not.toContain("2030-01-07T15:30:00.000Z");
    expect(half).toContain("2030-01-07T14:30:00.000Z"); // ends exactly when the busy time starts
    expect(half).toContain("2030-01-07T16:00:00.000Z"); // starts exactly when it ends

    const hour = iso(computeSlots(rules, { day: MONDAY, durationMinutes: 60, now, busy }));
    expect(hour).not.toContain("2030-01-07T14:30:00.000Z"); // would run into the busy time
  });

  it("offers nothing on a day the clinic is closed", () => {
    expect(computeSlots(rules, { day: "2030-01-06", durationMinutes: 30, now, busy: [] })).toEqual([]);
  });

  it("applies the minimum notice", () => {
    const tenPastNine = new Date("2030-01-07T14:10:00Z");
    const slots = computeSlots(rules, { day: MONDAY, durationMinutes: 30, now: tenPastNine, busy: [] });
    expect(slots[0].toISOString()).toBe("2030-01-07T15:30:00.000Z"); // 10:30 local, the first slot an hour away
  });

  it("offers nothing in the past or beyond the booking window", () => {
    expect(computeSlots(rules, { day: "2029-12-31", durationMinutes: 30, now, busy: [] })).toEqual([]);
    expect(computeSlots(rules, { day: "2030-03-04", durationMinutes: 30, now, busy: [] })).toEqual([]); // 62 days ahead
  });

  it("follows daylight saving time", () => {
    const summer = computeSlots(rules, {
      day: "2030-07-08",
      durationMinutes: 30,
      now: new Date("2030-07-01T12:00:00Z"),
      busy: [],
    });
    expect(summer[0].toISOString()).toBe("2030-07-08T13:00:00.000Z"); // 09:00 local, four hours behind UTC
  });
});
