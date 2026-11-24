"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { audit } from "@/server/audit";
import { forClinic } from "@/server/clinic-scope";
import { CURRENT_CLINIC_COOKIE } from "@/server/current-clinic";
import { prisma } from "@/server/db";
import { requireAdmin, requireUser } from "@/server/session";
import { type ActionResult, formText, parseBoolean, parseId } from "@/server/validation";

import { clinicFormSchema, type FieldErrors, readClinicForm, serviceFormSchema, toFieldErrors } from "./schema";

/** Creates a clinic (`clinicId` null) or updates one. Platform admins only. */
export async function saveClinic(
  clinicIdInput: string | null,
  form: FormData,
): Promise<ActionResult<{ clinicId: string }>> {
  const admin = await requireAdmin();
  const clinicId = clinicIdInput === null ? null : parseId(clinicIdInput);

  const parsed = clinicFormSchema.safeParse(readClinicForm(form));
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };
  const data = parsed.data;

  // A Retell agent or number routes calls to exactly one clinic.
  const errors: FieldErrors = {};
  const otherClinic = clinicId ? { id: { not: clinicId } } : {};
  if (
    data.retellAgentId &&
    (await prisma.clinic.count({ where: { retellAgentId: data.retellAgentId, ...otherClinic } }))
  ) {
    errors.retellAgentId = "Another clinic already uses this agent";
  }
  if (
    data.retellPhoneNumber &&
    (await prisma.clinic.count({ where: { retellPhoneNumber: data.retellPhoneNumber, ...otherClinic } }))
  ) {
    errors.retellPhoneNumber = "Another clinic already uses this number";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const clinic = clinicId
    ? await prisma.clinic.update({ where: { id: clinicId }, data })
    : await prisma.clinic.create({ data });

  await audit({
    actor: { type: "user", id: admin.id },
    action: clinicId ? "clinic.updated" : "clinic.created",
    clinicId: clinic.id,
    entityType: "Clinic",
    entityId: clinic.id,
  });
  revalidatePath("/dashboard", "layout");
  return { ok: true, clinicId: clinic.id };
}

/** Adds a service (`serviceId` null) or edits one. Platform admins only. */
export async function saveService(
  clinicIdInput: string,
  serviceIdInput: string | null,
  form: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const clinicId = parseId(clinicIdInput);
  const serviceId = serviceIdInput === null ? null : parseId(serviceIdInput);

  const parsed = serviceFormSchema.safeParse({
    name: formText(form, "name"),
    durationMinutes: formText(form, "durationMinutes"),
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  const db = forClinic(clinicId);
  const sameName = await db.service.count({
    where: {
      name: { equals: parsed.data.name, mode: "insensitive" },
      ...(serviceId ? { id: { not: serviceId } } : {}),
    },
  });
  if (sameName) return { ok: false, errors: { name: "This clinic already has a service with that name" } };

  const service = serviceId
    ? await db.service.update({ where: { id: serviceId }, data: parsed.data })
    : await db.service.create({ data: { clinicId, ...parsed.data } });

  await audit({
    actor: { type: "user", id: admin.id },
    action: serviceId ? "service.updated" : "service.created",
    clinicId,
    entityType: "Service",
    entityId: service.id,
  });
  revalidatePath(`/dashboard/clinics/${clinicId}`);
  return { ok: true };
}

/** Inactive services stay on past appointments but are no longer offered for booking. */
export async function setServiceActive(clinicIdInput: string, serviceIdInput: string, activeInput: boolean) {
  const admin = await requireAdmin();
  const clinicId = parseId(clinicIdInput);
  const serviceId = parseId(serviceIdInput);
  const active = parseBoolean(activeInput);

  await forClinic(clinicId).service.update({ where: { id: serviceId }, data: { active } });
  await audit({
    actor: { type: "user", id: admin.id },
    action: active ? "service.activated" : "service.deactivated",
    clinicId,
    entityType: "Service",
    entityId: serviceId,
  });
  revalidatePath(`/dashboard/clinics/${clinicId}`);
}

/** Changes which clinic the dashboard shows for this user. */
export async function switchClinic(clinicIdInput: string) {
  await requireUser();
  const clinicId = parseId(clinicIdInput);
  if (!(await prisma.clinic.count({ where: { id: clinicId } }))) return;

  (await cookies()).set(CURRENT_CLINIC_COOKIE, clinicId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/dashboard", "layout");
}
