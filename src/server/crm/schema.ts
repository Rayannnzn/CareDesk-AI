import { z } from "zod";

import { LeadStatus } from "@/generated/prisma/enums";
import { normalizeUsPhone } from "@/server/phone";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((value) => value || null);

const requiredPhone = z
  .string()
  .trim()
  .min(1, "Enter a phone number")
  .refine((value) => normalizeUsPhone(value) !== null, "Enter a valid US phone number")
  .transform((value) => normalizeUsPhone(value) as string);

const optionalEmail = z
  .string()
  .trim()
  .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address")
  .transform((value) => value || null);

export const customerFormSchema = z.object({
  firstName: optionalText(80),
  lastName: optionalText(80),
  phone: requiredPhone,
  email: optionalEmail,
  notes: optionalText(4000),
});

export const newLeadFormSchema = z.object({
  firstName: optionalText(80),
  lastName: optionalText(80),
  phone: requiredPhone,
  notes: optionalText(4000),
});

export const leadUpdateSchema = z.object({
  status: z.enum(LeadStatus, "Choose a status"),
  assignedToId: optionalText(64),
  notes: optionalText(4000),
});
