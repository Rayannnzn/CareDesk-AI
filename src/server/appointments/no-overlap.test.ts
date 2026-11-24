import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { forClinic } from "@/server/clinic-scope";
import { createTestClinic, deleteTestClinics } from "@/server/test-helpers";

// These tests exercise the "Appointment_no_overlap" database constraint directly.
describe("double-booking rule", () => {
  const clinics: string[] = [];

  async function setup() {
    const clinicId = (await createTestClinic("overlap")).id;
    clinics.push(clinicId);
    const db = forClinic(clinicId);
    const customer = await db.customer.create({ data: { clinicId, phone: "+12025550131" } });
    const service = await db.service.create({ data: { clinicId, name: "Exam", durationMinutes: 30 } });
    const book = (start: string, end: string, status?: "CANCELLED") =>
      db.appointment.create({
        data: {
          clinicId,
          customerId: customer.id,
          serviceId: service.id,
          startsAt: new Date(start),
          endsAt: new Date(end),
          status,
        },
      });
    return { db, book };
  }

  let book: Awaited<ReturnType<typeof setup>>["book"];

  beforeAll(async () => {
    ({ book } = await setup());
    await book("2030-01-07T15:00:00Z", "2030-01-07T15:30:00Z");
  });

  afterAll(async () => {
    await deleteTestClinics(clinics);
  });

  it("rejects an appointment that overlaps an active one", async () => {
    await expect(book("2030-01-07T15:15:00Z", "2030-01-07T15:45:00Z")).rejects.toThrow();
  });

  it("allows an appointment that starts exactly when the previous one ends", async () => {
    await expect(book("2030-01-07T15:30:00Z", "2030-01-07T16:00:00Z")).resolves.toBeDefined();
  });

  it("ignores cancelled appointments", async () => {
    await book("2030-01-08T15:00:00Z", "2030-01-08T15:30:00Z", "CANCELLED");
    await expect(book("2030-01-08T15:00:00Z", "2030-01-08T15:30:00Z")).resolves.toBeDefined();
  });

  it("does not block another clinic", async () => {
    const other = await setup();
    await expect(other.book("2030-01-07T15:00:00Z", "2030-01-07T15:30:00Z")).resolves.toBeDefined();
  });

  it("lets exactly one of two simultaneous bookings for the same slot succeed", async () => {
    const results = await Promise.allSettled([
      book("2030-01-09T15:00:00Z", "2030-01-09T15:30:00Z"),
      book("2030-01-09T15:00:00Z", "2030-01-09T15:30:00Z"),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });

  it("rejects an appointment that ends before it starts", async () => {
    await expect(book("2030-01-10T16:00:00Z", "2030-01-10T15:00:00Z")).rejects.toThrow();
  });
});
