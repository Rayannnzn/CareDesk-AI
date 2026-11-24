import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { forClinic } from "@/server/clinic-scope";
import { getClinicMetrics, percent, reportPeriod } from "@/server/metrics";
import { createTestClinic, deleteTestClinics } from "@/server/test-helpers";

describe("reportPeriod", () => {
  const now = new Date("2030-01-15T17:00:00Z"); // midday in New York

  it("defaults to the last 30 clinic-local days, ending today", () => {
    const period = reportPeriod({}, "America/New_York", now);
    expect(period).toMatchObject({ from: "2029-12-17", to: "2030-01-15" });
    expect(period.range.lt?.toISOString()).toBe("2030-01-16T05:00:00.000Z"); // the end day is included
  });

  it("uses the days in the URL and ignores anything malformed", () => {
    expect(reportPeriod({ from: "2030-01-01", to: "2030-01-07" }, "America/New_York", now)).toMatchObject({
      from: "2030-01-01",
      to: "2030-01-07",
    });
    expect(reportPeriod({ from: "last week", to: "2030-13-45x" }, "America/New_York", now).to).toBe("2030-01-15");
  });
});

describe("percent", () => {
  it("rounds, and has no answer when there is nothing to divide by", () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBeNull();
  });
});

describe("getClinicMetrics", () => {
  let clinicId: string;
  let otherClinicId: string;
  const inPeriod = new Date("2030-01-10T15:00:00Z");
  const beforePeriod = new Date("2029-06-01T15:00:00Z");
  const range = { gte: new Date("2030-01-01T05:00:00Z"), lt: new Date("2030-02-01T05:00:00Z") };
  const now = new Date("2030-01-15T12:00:00Z");

  async function fill(id: string, tag: string) {
    const db = forClinic(id);
    const customer = await db.customer.create({ data: { clinicId: id, phone: "+12025550161" } });
    const service = await db.service.create({ data: { clinicId: id, name: "Exam", durationMinutes: 30 } });
    const call = (status: "COMPLETED" | "ABANDONED" | "FAILED" | "TRANSFERRED", extra = {}) => ({
      clinicId: id,
      retellCallId: `metrics_${tag}_${crypto.randomUUID()}`,
      fromNumber: customer.phone,
      status,
      createdAt: inPeriod,
      ...extra,
    });
    await db.call.createMany({
      data: [
        call("COMPLETED", { outcome: "APPOINTMENT_BOOKED" }),
        call("COMPLETED", { outcome: "INQUIRY_RESOLVED" }),
        call("ABANDONED", { outcome: "FOLLOW_UP_REQUIRED" }),
        call("FAILED", { outcome: "FOLLOW_UP_REQUIRED" }),
        call("TRANSFERRED", { outcome: "HUMAN_HANDOFF_REQUIRED" }),
        call("COMPLETED", { createdAt: beforePeriod }), // outside the period
      ],
    });
    await db.lead.createMany({
      data: [
        { clinicId: id, customerId: customer.id, source: "INBOUND_CALL", status: "NEW", createdAt: inPeriod },
        { clinicId: id, customerId: customer.id, source: "INBOUND_CALL", status: "NEW", createdAt: inPeriod },
        { clinicId: id, customerId: customer.id, source: "MANUAL", status: "CONVERTED", createdAt: inPeriod },
        { clinicId: id, customerId: customer.id, source: "MANUAL", status: "LOST", createdAt: beforePeriod },
      ],
    });
    const appointment = { clinicId: id, customerId: customer.id, serviceId: service.id, createdAt: inPeriod };
    await db.appointment.createMany({
      data: [
        // In the future, relative to "now".
        { ...appointment, startsAt: new Date("2030-01-20T15:00:00Z"), endsAt: new Date("2030-01-20T15:30:00Z") },
        {
          ...appointment,
          status: "RESCHEDULED",
          startsAt: new Date("2030-01-21T15:00:00Z"),
          endsAt: new Date("2030-01-21T15:30:00Z"),
        },
        {
          ...appointment,
          status: "CANCELLED",
          startsAt: new Date("2030-01-22T15:00:00Z"),
          endsAt: new Date("2030-01-22T15:30:00Z"),
        },
        // Already happened.
        {
          ...appointment,
          status: "COMPLETED",
          startsAt: new Date("2030-01-11T15:00:00Z"),
          endsAt: new Date("2030-01-11T15:30:00Z"),
        },
      ],
    });
    await db.task.createMany({
      data: [
        { clinicId: id, title: "Call back", source: "MISSED_CALL", status: "COMPLETED", createdAt: inPeriod },
        { clinicId: id, title: "Call back", source: "MISSED_CALL", createdAt: inPeriod },
        { clinicId: id, title: "Something else", source: "MANUAL", createdAt: inPeriod },
      ],
    });
  }

  beforeAll(async () => {
    clinicId = (await createTestClinic("metrics")).id;
    otherClinicId = (await createTestClinic("metrics other")).id;
    await fill(clinicId, "a");
    // A second clinic with the same data: none of it may be counted for the first.
    await fill(otherClinicId, "b");
  });

  afterAll(async () => {
    await deleteTestClinics([clinicId, otherClinicId]);
  });

  it("counts one clinic's records in the period, and only those", async () => {
    expect(await getClinicMetrics(clinicId, range, now)).toEqual({
      calls: { total: 5, completed: 2, abandoned: 1, failed: 1, transferred: 1, missed: 2, booked: 1, handoffs: 1 },
      leads: { total: 3, new: 2, converted: 1 },
      appointments: { total: 4, confirmed: 2, cancelled: 1, upcoming: 2 },
      missedCallTasks: { total: 2, recovered: 1 },
    });
  });
});
