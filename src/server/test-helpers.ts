import { prisma } from "@/server/db";

/** Creates a throwaway clinic for a database test. Delete it with `deleteTestClinics`. */
export async function createTestClinic(name: string) {
  return prisma.clinic.create({
    data: {
      name: `[test] ${name} ${crypto.randomUUID()}`,
      timezone: "America/New_York",
      businessHours: { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null },
    },
  });
}

/** Deleting a clinic removes everything it owns. */
export async function deleteTestClinics(ids: string[]) {
  await prisma.clinic.deleteMany({ where: { id: { in: ids } } });
}
