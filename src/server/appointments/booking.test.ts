import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  bookAppointment,
  cancelAppointment,
  closeAppointment,
  rescheduleAppointment,
} from "@/server/appointments/booking";
import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { calendarEventId, JOB_CALENDAR_SYNC, JOB_SMS, jobHandlers } from "@/server/jobs/handlers";
import { fakeCalendar, fakeSms } from "@/server/providers";
import { deleteTestClinics } from "@/server/test-helpers";

// The clinic is open Mon-Fri 09:00-17:00 New York time. 2030-01-07 is a Monday, and in
// January 09:00 local is 14:00 UTC. "Now" is fixed a week earlier.
const now = new Date("2030-01-01T12:00:00Z");
const actor = { type: "system" } as const;
const at = (time: string) => new Date(`2030-01-07T${time}:00Z`);

const weekday = { open: "09:00", close: "17:00" };
let clinicId: string;
let calendarId: string;
let exam: string; // 30 minutes
let filling: string; // 60 minutes
let avery: string;
let jordan: string;
const appointmentIds: string[] = [];

async function book(startsAt: Date, options: { customerId?: string; serviceId?: string } = {}) {
  const result = await bookAppointment({
    clinicId,
    customerId: options.customerId ?? avery,
    serviceId: options.serviceId ?? exam,
    startsAt,
    actor,
    now,
  });
  if (result.ok) appointmentIds.push(result.appointment.id);
  return result;
}

beforeAll(async () => {
  calendarId = `test-calendar-${crypto.randomUUID()}`;
  const clinic = await prisma.clinic.create({
    data: {
      name: `[test] booking ${crypto.randomUUID()}`,
      timezone: "America/New_York",
      businessHours: { mon: weekday, tue: weekday, wed: weekday, thu: weekday, fri: weekday, sat: null, sun: null },
      cancellationNoticeMinutes: 120,
      calendarId,
    },
  });
  clinicId = clinic.id;
  const db = forClinic(clinicId);
  exam = (await db.service.create({ data: { clinicId, name: "Exam", durationMinutes: 30 } })).id;
  filling = (await db.service.create({ data: { clinicId, name: "Filling", durationMinutes: 60 } })).id;
  avery = (
    await db.customer.create({ data: { clinicId, firstName: "Avery", lastName: "Stone", phone: "+12025550171" } })
  ).id;
  jordan = (await db.customer.create({ data: { clinicId, firstName: "Jordan", phone: "+12025550172" } })).id;
});

beforeEach(() => {
  fakeCalendar.reset();
  fakeSms.reset();
});

afterAll(async () => {
  await prisma.job.deleteMany({
    where: { OR: appointmentIds.map((id) => ({ payload: { path: ["appointmentId"], equals: id } })) },
  });
  await deleteTestClinics([clinicId]);
});

describe("booking", () => {
  it("books a free slot and queues the calendar update and the confirmation text", async () => {
    const result = await book(at("14:00"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.appointment.status).toBe("CONFIRMED");
    expect(result.appointment.endsAt.toISOString()).toBe("2030-01-07T14:30:00.000Z");
    const jobs = await prisma.job.findMany({
      where: { payload: { path: ["appointmentId"], equals: result.appointment.id } },
    });
    expect(jobs.map((job) => job.type).sort()).toEqual([JOB_CALENDAR_SYNC, JOB_SMS]);
  });

  it("refuses times that are not real slots", async () => {
    expect(await book(at("22:00"))).toEqual({ ok: false, reason: "SLOT_UNAVAILABLE" }); // 17:00 local, closed
    expect(await book(at("15:10"))).toEqual({ ok: false, reason: "SLOT_UNAVAILABLE" }); // off the 30-minute grid
    expect(await book(new Date("2030-01-06T15:00:00Z"))).toEqual({ ok: false, reason: "SLOT_UNAVAILABLE" }); // Sunday
  });

  it("refuses a slot the clinic has blocked in its own calendar", async () => {
    fakeCalendar.externalBusy.set(calendarId, [{ start: at("15:00"), end: at("16:00") }]);
    expect(await book(at("15:00"))).toEqual({ ok: false, reason: "SLOT_UNAVAILABLE" });
  });

  it("does not guess when the clinic's calendar cannot be read", async () => {
    fakeCalendar.failWith = new Error("calendar is down");
    expect(await book(at("15:00"))).toEqual({ ok: false, reason: "CALENDAR_UNAVAILABLE" });
  });

  it("refuses an unknown service or a customer from nowhere", async () => {
    expect(await book(at("15:00"), { serviceId: "missing" })).toEqual({ ok: false, reason: "SERVICE_NOT_FOUND" });
    expect(await book(at("15:00"), { customerId: "missing" })).toEqual({ ok: false, reason: "CUSTOMER_NOT_FOUND" });
  });

  it("lets exactly one of two simultaneous bookings for the same slot succeed", async () => {
    const results = await Promise.all([
      book(at("16:00"), { customerId: avery }),
      book(at("16:00"), { customerId: jordan }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({ ok: false, reason: "SLOT_UNAVAILABLE" });
  });
});

describe("cancelling", () => {
  it("holds the AI to the clinic's notice period, and lets the team override it", async () => {
    const booked = await book(at("17:00"));
    if (!booked.ok) throw new Error("setup failed");
    const appointmentId = booked.appointment.id;
    const oneHourBefore = new Date(at("17:00").getTime() - 60 * 60_000); // notice is two hours

    expect(
      await cancelAppointment({ clinicId, appointmentId, enforceNotice: true, actor, now: oneHourBefore }),
    ).toEqual({
      ok: false,
      reason: "TOO_LATE",
    });
    const cancelled = await cancelAppointment({
      clinicId,
      appointmentId,
      enforceNotice: false,
      actor,
      now: oneHourBefore,
    });
    expect(cancelled.ok && cancelled.appointment.status).toBe("CANCELLED");

    // A second cancel is refused, and the slot is free again.
    expect(await cancelAppointment({ clinicId, appointmentId, enforceNotice: false, actor, now })).toEqual({
      ok: false,
      reason: "NOT_ACTIVE",
    });
    expect((await book(at("17:00"))).ok).toBe(true);
  });

  it("cannot cancel another clinic's appointment or one that has started", async () => {
    const booked = await book(at("17:30"));
    if (!booked.ok) throw new Error("setup failed");
    const appointmentId = booked.appointment.id;

    expect(
      await cancelAppointment({ clinicId: "other-clinic", appointmentId, enforceNotice: false, actor, now }),
    ).toEqual({ ok: false, reason: "NOT_FOUND" });
    expect(await cancelAppointment({ clinicId, appointmentId, enforceNotice: false, actor, now: at("17:45") })).toEqual(
      { ok: false, reason: "ALREADY_STARTED" },
    );
  });
});

describe("rescheduling", () => {
  it("moves an appointment, frees its old slot, and refuses a taken one", async () => {
    const first = await book(at("18:00"), { serviceId: filling }); // 18:00-19:00
    const other = await book(at("19:30"));
    if (!first.ok || !other.ok) throw new Error("setup failed");
    const appointmentId = first.appointment.id;

    expect(
      await rescheduleAppointment({ clinicId, appointmentId, startsAt: at("19:00"), enforceNotice: true, actor, now }),
    ).toEqual({ ok: false, reason: "SLOT_UNAVAILABLE" }); // 19:00-20:00 would run into the 19:30 exam

    // Half an hour later overlaps only its own old time, which does not count.
    const moved = await rescheduleAppointment({
      clinicId,
      appointmentId,
      startsAt: at("18:30"),
      enforceNotice: true,
      actor,
      now,
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.appointment.status).toBe("RESCHEDULED");
    expect(moved.appointment.startsAt.toISOString()).toBe("2030-01-07T18:30:00.000Z");
    expect(moved.appointment.endsAt.toISOString()).toBe("2030-01-07T19:30:00.000Z");
    expect((await book(at("18:00"))).ok).toBe(true); // the first half hour is free again
  });
});

describe("closing", () => {
  it("records a no-show only after the appointment time", async () => {
    const booked = await book(at("20:00"));
    if (!booked.ok) throw new Error("setup failed");
    const appointmentId = booked.appointment.id;

    expect(await closeAppointment({ clinicId, appointmentId, outcome: "NO_SHOW", actor, now })).toEqual({
      ok: false,
      reason: "NOT_STARTED",
    });
    const closed = await closeAppointment({ clinicId, appointmentId, outcome: "NO_SHOW", actor, now: at("21:00") });
    expect(closed.ok && closed.appointment.status).toBe("NO_SHOW");
  });
});

describe("follow-up jobs", () => {
  it("writes the calendar event, then removes it when the appointment is cancelled", async () => {
    const booked = await book(at("20:30"));
    if (!booked.ok) throw new Error("setup failed");
    const { id } = booked.appointment;

    await jobHandlers[JOB_CALENDAR_SYNC]({ appointmentId: id });
    const event = fakeCalendar.events.get(calendarId)?.get(calendarEventId(id));
    expect(event?.summary).toBe("Exam: Avery Stone");
    expect(event?.start.toISOString()).toBe("2030-01-07T20:30:00.000Z");
    expect((await prisma.appointment.findUniqueOrThrow({ where: { id } })).calendarEventId).toBe(calendarEventId(id));

    // Running it again updates the same event instead of adding a second one.
    await jobHandlers[JOB_CALENDAR_SYNC]({ appointmentId: id });
    expect(fakeCalendar.events.get(calendarId)?.size).toBe(1);

    await cancelAppointment({ clinicId, appointmentId: id, enforceNotice: false, actor, now });
    await jobHandlers[JOB_CALENDAR_SYNC]({ appointmentId: id });
    expect(fakeCalendar.events.get(calendarId)?.size).toBe(0);
  });

  it("texts the customer the clinic name and time, and nothing about the service", async () => {
    const booked = await book(at("21:00"));
    if (!booked.ok) throw new Error("setup failed");

    await jobHandlers[JOB_SMS]({ appointmentId: booked.appointment.id, kind: "booked" });
    expect(fakeSms.sent).toHaveLength(1);
    expect(fakeSms.sent[0].to).toBe("+12025550171");
    expect(fakeSms.sent[0].body).toMatch(
      /^\[test\] booking .*: your appointment is booked for Mon, Jan 7 at 4:00 PM\.$/,
    );
    expect(fakeSms.sent[0].body).not.toContain("Exam");
  });
});
