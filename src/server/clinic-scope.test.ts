import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { createTestClinic, deleteTestClinics } from "@/server/test-helpers";

describe("clinic isolation", () => {
  let a: string;
  let b: string;
  let customerA: string;
  let customerB: string;

  beforeAll(async () => {
    a = (await createTestClinic("A")).id;
    b = (await createTestClinic("B")).id;
    customerA = (await forClinic(a).customer.create({ data: { clinicId: a, phone: "+12025550121" } })).id;
    customerB = (await forClinic(b).customer.create({ data: { clinicId: b, phone: "+12025550122" } })).id;
  });

  afterAll(async () => {
    await deleteTestClinics([a, b]);
  });

  it("lists only the clinic's own rows", async () => {
    const rows = await forClinic(a).customer.findMany();
    expect(rows.map((row) => row.id)).toEqual([customerA]);
    expect(await forClinic(a).customer.count()).toBe(1);
  });

  it("cannot read another clinic's row by ID", async () => {
    expect(await forClinic(a).customer.findUnique({ where: { id: customerB } })).toBeNull();
    expect(await forClinic(a).customer.findFirst({ where: { id: customerB } })).toBeNull();
  });

  it("cannot update or delete another clinic's row", async () => {
    await expect(forClinic(a).customer.update({ where: { id: customerB }, data: { notes: "x" } })).rejects.toThrow();
    await expect(forClinic(a).customer.delete({ where: { id: customerB } })).rejects.toThrow();
    expect((await forClinic(a).customer.updateMany({ where: { id: customerB }, data: { notes: "x" } })).count).toBe(0);
    expect((await forClinic(a).customer.deleteMany({ where: { id: customerB } })).count).toBe(0);
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: customerB } })).notes).toBeNull();
  });

  it("always creates rows in its own clinic, whatever clinicId the caller passes", async () => {
    const created = await forClinic(a).customer.create({ data: { clinicId: b, phone: "+12025550123" } });
    expect(created.clinicId).toBe(a);
  });

  it("cannot move a row to another clinic", async () => {
    const updated = await forClinic(a).customer.update({ where: { id: customerA }, data: { clinicId: b } });
    expect(updated.clinicId).toBe(a);
  });

  it("is stopped by the database from linking to another clinic's customer", async () => {
    await expect(
      forClinic(a).lead.create({ data: { clinicId: a, customerId: customerB, source: "MANUAL" } }),
    ).rejects.toThrow();
  });
});
