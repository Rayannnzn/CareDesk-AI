import { z } from "zod";

import { normalizeUsPhone } from "@/server/phone";

import { businessHoursSchema, WEEKDAYS } from "./business-hours";

/** The platform is US-only, so clinics pick from US timezones. */
export const US_TIMEZONES = [
  { value: "America/New_York", label: "Eastern" },
  { value: "America/Chicago", label: "Central" },
  { value: "America/Denver", label: "Mountain" },
  { value: "America/Phoenix", label: "Mountain (Arizona, no daylight saving)" },
  { value: "America/Los_Angeles", label: "Pacific" },
  { value: "America/Anchorage", label: "Alaska" },
  { value: "Pacific/Honolulu", label: "Hawaii" },
] as const;

/** "America/New_York" -> "Eastern". Unknown zones are returned as they are. */
export function timezoneLabel(timeZone: string): string {
  return US_TIMEZONES.find((zone) => zone.value === timeZone)?.label ?? timeZone;
}

export const SLOT_INTERVALS = [10, 15, 20, 30, 60] as const;

const WEEK_IN_MINUTES = 7 * 24 * 60;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((value) => value || null);

const optionalPhone = z
  .string()
  .trim()
  .refine((value) => value === "" || normalizeUsPhone(value) !== null, "Enter a valid US phone number")
  .transform((value) => (value === "" ? null : normalizeUsPhone(value)));

const optionalEmail = z
  .string()
  .trim()
  .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address")
  .transform((value) => value || null);

const emailList = z
  .string()
  .transform((value) => value.split(/[\s,;]+/).filter(Boolean))
  .pipe(z.array(z.email("Enter valid email addresses, separated by commas")).max(20, "Use 20 recipients or fewer"));

const minutes = z.coerce
  .number("Enter a number")
  .int("Enter a whole number")
  .min(0, "Cannot be negative")
  .max(WEEK_IN_MINUTES);

/** Settings the AI receptionist cannot safely run without (PRD 4.9). */
const REQUIRED_TO_ACTIVATE = ["retellAgentId", "transferNumber", "emergencyScript", "emergencyNumber"] as const;

export const clinicFormSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the clinic name").max(120, "Use 120 characters or fewer"),
    address: optionalText(300),
    phone: optionalPhone,
    email: optionalEmail,
    timezone: z.enum(
      US_TIMEZONES.map((zone) => zone.value),
      "Choose a timezone",
    ),
    businessHours: businessHoursSchema,
    slotIntervalMinutes: z.coerce
      .number()
      .refine((value) => (SLOT_INTERVALS as readonly number[]).includes(value), "Choose a slot length"),
    minNoticeMinutes: minutes,
    maxAdvanceDays: z.coerce.number("Enter a number").int("Enter a whole number").min(1, "Use at least 1 day").max(365),
    cancellationNoticeMinutes: minutes,
    instructions: optionalText(4000),
    retellAgentId: optionalText(200),
    retellPhoneNumber: optionalPhone,
    transferNumber: optionalPhone,
    fallbackNumber: optionalPhone,
    emergencyScript: optionalText(1000),
    emergencyNumber: optionalPhone,
    calendarId: optionalText(300),
    reportRecipients: emailList,
    active: z.boolean(),
  })
  .superRefine((clinic, ctx) => {
    if (!clinic.active) return;
    for (const field of REQUIRED_TO_ACTIVATE) {
      if (!clinic[field]) {
        ctx.addIssue({ code: "custom", path: [field], message: "Required before the clinic can be activated" });
      }
    }
  });

export type ClinicFormValues = z.infer<typeof clinicFormSchema>;

export const serviceFormSchema = z.object({
  name: z.string().trim().min(1, "Enter the service name").max(80, "Use 80 characters or fewer"),
  durationMinutes: z.coerce
    .number("Enter a number")
    .int("Enter a whole number")
    .min(5, "Use at least 5 minutes")
    .max(480, "Use 480 minutes or fewer"),
});

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** Turns the clinic form's flat fields into the shape `clinicFormSchema` validates. */
export function readClinicForm(form: FormData) {
  return {
    name: text(form, "name"),
    address: text(form, "address"),
    phone: text(form, "phone"),
    email: text(form, "email"),
    timezone: text(form, "timezone"),
    businessHours: Object.fromEntries(
      WEEKDAYS.map((day) => [
        day,
        form.get(`hours.${day}.enabled`) === "on"
          ? { open: text(form, `hours.${day}.open`), close: text(form, `hours.${day}.close`) }
          : null,
      ]),
    ),
    slotIntervalMinutes: text(form, "slotIntervalMinutes"),
    minNoticeMinutes: text(form, "minNoticeMinutes"),
    maxAdvanceDays: text(form, "maxAdvanceDays"),
    cancellationNoticeMinutes: text(form, "cancellationNoticeMinutes"),
    instructions: text(form, "instructions"),
    retellAgentId: text(form, "retellAgentId"),
    retellPhoneNumber: text(form, "retellPhoneNumber"),
    transferNumber: text(form, "transferNumber"),
    fallbackNumber: text(form, "fallbackNumber"),
    emergencyScript: text(form, "emergencyScript"),
    emergencyNumber: text(form, "emergencyNumber"),
    calendarId: text(form, "calendarId"),
    reportRecipients: text(form, "reportRecipients"),
    active: form.get("active") === "on",
  };
}

export type FieldErrors = Record<string, string>;

/** First message per field. Opening-hours errors are keyed by day, e.g. `businessHours.mon`. */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const [field, day] = issue.path;
    const key = field === "businessHours" && day ? `businessHours.${String(day)}` : String(field ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}
