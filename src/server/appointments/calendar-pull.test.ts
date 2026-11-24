import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bookAppointment } from "@/server/appointments/booking";
import { pullCalendarChanges } from "@/server/appointments/calendar-pull";
import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { calendarEventId, JOB_CALENDAR_SYNC, JOB_SMS, jobHandlers } from "@/server/jobs/handlers";
import { fakeCalendar } from "@/server/providers";
import { createTestClinic, deleteTestClinics } from "@/server/test-helpers";

// Open Mon-Fri 09:00-17:00 New York time. 2030-01-07 is a Monday: 09:00 local is 14:00 UTC.
const now = new Date("2030-01-01T12:00:00Z");
const at = (time: string) => new Date(`2030-01-07T${time}:00Z`);
const weekday = { open: "09:00", close: "17:00" };

let clinicId: string;
let calendarId: string;
let first: string;
let second: string;
const appointmentIds: string[] = [];

/** Books an appointment and writes its event to the (fake) clinic calendar. */
async function bookAndSync(customerId: string, serviceId: string, startsAt: Date) {
  const result = await bookAppointment({ clinicId, customerId, serviceId, startsAt, actor: { type: "system" }, now });
  if (!result.ok) throw new Error(`setup failed: ${result.reason}`);
  appointmentIds.push(result.appointment.id);
  await jobHandlers[JOB_CALENDAR_SYNC]({ appointmentId: result.appointment.id });
  return result.appointment.id;
}

const smsKinds = async (appointmentId: string) =>
  (await prisma.job.findMany({ where: { type: JOB_SMS, payload: { path: ["appointmentId"], equals: appointmentId } } }))
    .map((job) => (job.payload as { kind: string }).kind)
    .sort();

beforeAll(async () => {
  fakeCalendar.reset();
  calendarId = `test-calendar-${crypto.randomUUID()}`;
  clinicId = (await createTestClinic("calendar pull")).id;
  await prisma.clinic.update({
    where: { id: clinicId },
    data: {
      calendarId,
      businessHours: { mon: weekday, tue: weekday, wed: weekday, thu: weekday, fri: weekday, sat: null, sun: null },
    },
  });
  const db = forClinic(clinicId);
  const exam = await db.service.create({ data: { clinicId, name: "Exam", durationMinutes: 30 } });
  const avery = await db.customer.create({ data: { clinicId, firstName: "Avery", phone: "+12025550176" } });
  const jordan = await db.customer.create({ data: { clinicId, firstName: "Jordan", phone: "+12025550177" } });
  first = await bookAndSync(avery.id, exam.id, at("14:00"));
  second = await bookAndSync(jordan.id, exam.id, at("17:00"));
});

afterAll(async () => {
  await prisma.job.deleteMany({
    where: { OR: appointmentIds.map((id) => ({ payload: { path: ["appointmentId"], equals: id } })) },
  });
  await deleteTestClinics([clinicId]);
});

const appointment = (id: string) => prisma.appointment.findUniqueOrThrow({ where: { id } });

describe("changes made in the clinic's calendar", () => {
  it("ignores the platform's own writes coming back", async () => {
    expect(await pullCalendarChanges(clinicId)).toEqual({ applied: 0 });
    expect((await appointment(first)).status).toBe("CONFIRMED");
  });

  it("moves the appointment when staff move its event, and texts the customer", async () => {
    fakeCalendar.staffMoves(calendarId, calendarEventId(first), at("16:00"), at("16:30"));
    expect(await pullCalendarChanges(clinicId)).toEqual({ applied: 1 });

    const moved = await appointment(first);
    expect(moved.status).toBe("RESCHEDULED");
    expect(moved.startsAt.toISOString()).toBe("2030-01-07T16:00:00.000Z");
    expect(await smsKinds(first)).toEqual(["booked", "rescheduled"]);
  });

  it("applies each change once", async () => {
    expect(await pullCalendarChanges(clinicId)).toEqual({ applied: 0 });
    expect(await smsKinds(first)).toEqual(["booked", "rescheduled"]);
  });

  it("refuses a move onto another appointment, restores the event, and alerts the team", async () => {
    fakeCalendar.staffMoves(calendarId, calendarEventId(first), at("17:00"), at("17:30"));
    expect(await pullCalendarChanges(clinicId)).toEqual({ applied: 0 });

    expect((await appointment(first)).startsAt.toISOString()).toBe("2030-01-07T16:00:00.000Z");
    const tasks = await forClinic(clinicId).task.findMany();
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ urgent: true, title: "Calendar change clashes with another appointment" });

    // The queued calendar job puts the event back at the platform's time.
    await jobHandlers[JOB_CALENDAR_SYNC]({ appointmentId: first });
    expect(fakeCalendar.events.get(calendarId)?.get(calendarEventId(first))?.start.toISOString()).toBe(
      "2030-01-07T16:00:00.000Z",
    );
  });

  it("cancels the appointment when staff delete its event, and texts the customer", async () => {
    fakeCalendar.staffDeletes(calendarId, calendarEventId(second));
    expect(await pullCalendarChanges(clinicId)).toEqual({ applied: 1 });

    expect((await appointment(second)).status).toBe("CANCELLED");
    expect(await smsKinds(second)).toEqual(["booked", "cancelled"]);
  });

  it("does nothing for a clinic with no calendar connected", async () => {
    const other = await createTestClinic("no calendar");
    try {
      expect(await pullCalendarChanges(other.id)).toEqual({ applied: 0 });
    } finally {
      await deleteTestClinics([other.id]);
    }
  });
});
