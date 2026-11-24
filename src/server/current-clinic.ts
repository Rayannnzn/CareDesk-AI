import { cache } from "react";

import { cookies } from "next/headers";

import { prisma } from "@/server/db";

export const CURRENT_CLINIC_COOKIE = "clinic_id";

/** Every clinic, for the header switcher. Cached per request. */
export const listClinicOptions = cache(() =>
  prisma.clinic.findMany({
    select: { id: true, name: true, timezone: true, active: true },
    orderBy: { name: "asc" },
  }),
);

/**
 * The clinic the dashboard is showing: the one chosen in the header switcher, else the
 * first by name. Null only when no clinic exists yet.
 */
export const getCurrentClinic = cache(async () => {
  const clinics = await listClinicOptions();
  const chosen = (await cookies()).get(CURRENT_CLINIC_COOKIE)?.value;
  return clinics.find((clinic) => clinic.id === chosen) ?? clinics[0] ?? null;
});

/** Looks a clinic up by ID for a server action. Throws when it does not exist. */
export async function getClinic(clinicId: string) {
  return prisma.clinic.findUniqueOrThrow({
    where: { id: clinicId },
    select: { id: true, name: true, timezone: true },
  });
}
