"use server";

import { revalidatePath } from "next/cache";

import { audit } from "@/server/audit";
import { forClinic } from "@/server/clinic-scope";
import { toFieldErrors } from "@/server/clinics/schema";
import { getClinic } from "@/server/current-clinic";
import { requireUser } from "@/server/session";
import { isAssignable } from "@/server/team/queries";
import { type ActionResult, formText, parseId } from "@/server/validation";

import { findOrCreateCustomer } from "./customers";
import { customerFormSchema, leadUpdateSchema, newLeadFormSchema } from "./schema";

// Every action takes the clinic ID from the page that rendered the form, not from the
// "current clinic" cookie, so a form opened for one clinic can never write to another.

/** Adds a customer (`customerId` null) or edits one. */
export async function saveCustomer(
  clinicIdInput: string,
  customerIdInput: string | null,
  form: FormData,
): Promise<ActionResult<{ customerId: string }>> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const customerId = customerIdInput === null ? null : parseId(customerIdInput);

  const parsed = customerFormSchema.safeParse({
    firstName: formText(form, "firstName"),
    lastName: formText(form, "lastName"),
    phone: formText(form, "phone"),
    email: formText(form, "email"),
    notes: formText(form, "notes"),
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  const db = forClinic(clinic.id);
  const samePhone = await db.customer.count({
    where: { phone: parsed.data.phone, ...(customerId ? { id: { not: customerId } } : {}) },
  });
  if (samePhone) return { ok: false, errors: { phone: "Another customer already has this phone number" } };

  const customer = customerId
    ? await db.customer.update({ where: { id: customerId }, data: parsed.data })
    : await db.customer.create({ data: { clinicId: clinic.id, ...parsed.data } });

  await audit({
    actor: { type: "user", id: user.id },
    action: customerId ? "customer.updated" : "customer.created",
    clinicId: clinic.id,
    entityType: "Customer",
    entityId: customer.id,
  });
  revalidatePath("/dashboard/customers");
  return { ok: true, customerId: customer.id };
}

const OPEN_LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "APPOINTMENT_BOOKED"] as const;

/** Adds a lead by hand. The customer is matched by phone number, or created. */
export async function createLead(clinicIdInput: string, form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));

  const parsed = newLeadFormSchema.safeParse({
    firstName: formText(form, "firstName"),
    lastName: formText(form, "lastName"),
    phone: formText(form, "phone"),
    notes: formText(form, "notes"),
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  const db = forClinic(clinic.id);
  const customer = await findOrCreateCustomer(db, clinic.id, parsed.data);
  const openLead = await db.lead.count({ where: { customerId: customer.id, status: { in: [...OPEN_LEAD_STATUSES] } } });
  if (openLead) return { ok: false, errors: { phone: "This customer already has an open lead" } };

  const lead = await db.lead.create({
    data: { clinicId: clinic.id, customerId: customer.id, source: "MANUAL", notes: parsed.data.notes },
  });
  await audit({
    actor: { type: "user", id: user.id },
    action: "lead.created",
    clinicId: clinic.id,
    entityType: "Lead",
    entityId: lead.id,
  });
  revalidatePath("/dashboard/leads");
  return { ok: true };
}

/** Changes a lead's status, owner and notes. */
export async function updateLead(clinicIdInput: string, leadIdInput: string, form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const leadId = parseId(leadIdInput);

  const parsed = leadUpdateSchema.safeParse({
    status: formText(form, "status"),
    assignedToId: formText(form, "assignedToId"),
    notes: formText(form, "notes"),
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };
  const { status, assignedToId, notes } = parsed.data;
  if (assignedToId && !(await isAssignable(assignedToId))) {
    return { ok: false, errors: { assignedToId: "Choose an active team member" } };
  }

  const db = forClinic(clinic.id);
  const current = await db.lead.findUniqueOrThrow({ where: { id: leadId }, select: { status: true } });
  await db.lead.update({
    where: { id: leadId },
    data: {
      status,
      assignedToId,
      notes,
      // Moving a lead forward counts as contact with the customer.
      lastContactAt: status !== current.status && status !== "NEW" ? new Date() : undefined,
    },
  });
  await audit({
    actor: { type: "user", id: user.id },
    action: "lead.updated",
    clinicId: clinic.id,
    entityType: "Lead",
    entityId: leadId,
    meta: { status },
  });
  revalidatePath("/dashboard/leads");
  return { ok: true };
}
