"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { TaskStatus } from "@/generated/prisma/enums";
import { audit } from "@/server/audit";
import { forClinic } from "@/server/clinic-scope";
import { toFieldErrors } from "@/server/clinics/schema";
import { getClinic } from "@/server/current-clinic";
import { requireUser } from "@/server/session";
import { isAssignable } from "@/server/team/queries";
import { zonedToUtc } from "@/server/time";
import { type ActionResult, formText, parseId } from "@/server/validation";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((value) => value || null);

const taskFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200, "Use 200 characters or fewer"),
  description: optionalText(4000),
  // As sent by <input type="datetime-local">, in the clinic's timezone.
  dueAt: z
    .string()
    .refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value), "Enter a valid date and time"),
  assignedToId: optionalText(64),
  customerId: optionalText(64),
  leadId: optionalText(64),
  urgent: z.boolean(),
});

/** Adds a task (`taskId` null) or edits one. */
export async function saveTask(
  clinicIdInput: string,
  taskIdInput: string | null,
  form: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const taskId = taskIdInput === null ? null : parseId(taskIdInput);

  const parsed = taskFormSchema.safeParse({
    title: formText(form, "title"),
    description: formText(form, "description"),
    dueAt: formText(form, "dueAt"),
    assignedToId: formText(form, "assignedToId"),
    customerId: formText(form, "customerId"),
    leadId: formText(form, "leadId"),
    urgent: form.get("urgent") === "on",
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };
  const { dueAt, assignedToId, customerId, leadId, ...rest } = parsed.data;

  if (assignedToId && !(await isAssignable(assignedToId))) {
    return { ok: false, errors: { assignedToId: "Choose an active team member" } };
  }
  // Optional links are not covered by a composite foreign key, so check they belong to this clinic.
  const db = forClinic(clinic.id);
  if (customerId && !(await db.customer.count({ where: { id: customerId } }))) {
    return { ok: false, errors: { form: "That customer does not belong to this clinic" } };
  }
  if (leadId && !(await db.lead.count({ where: { id: leadId } }))) {
    return { ok: false, errors: { form: "That lead does not belong to this clinic" } };
  }

  const data = {
    ...rest,
    dueAt: dueAt ? zonedToUtc(dueAt, clinic.timezone) : null,
    assignedToId,
    customerId,
    leadId,
  };
  const task = taskId
    ? await db.task.update({ where: { id: taskId }, data })
    : await db.task.create({ data: { clinicId: clinic.id, ...data } });

  await audit({
    actor: { type: "user", id: user.id },
    action: taskId ? "task.updated" : "task.created",
    clinicId: clinic.id,
    entityType: "Task",
    entityId: task.id,
  });
  revalidatePath("/dashboard/tasks");
  return { ok: true };
}

export async function setTaskStatus(clinicIdInput: string, taskIdInput: string, statusInput: string): Promise<void> {
  const user = await requireUser();
  const clinic = await getClinic(parseId(clinicIdInput));
  const taskId = parseId(taskIdInput);
  const status = z.enum(TaskStatus).parse(statusInput);

  await forClinic(clinic.id).task.update({
    where: { id: taskId },
    data: { status, completedAt: status === "COMPLETED" ? new Date() : null },
  });
  await audit({
    actor: { type: "user", id: user.id },
    action: "task.status_changed",
    clinicId: clinic.id,
    entityType: "Task",
    entityId: taskId,
    meta: { status },
  });
  revalidatePath("/dashboard/tasks");
}
