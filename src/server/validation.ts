import { z } from "zod";

import type { FieldErrors } from "@/server/clinics/schema";

/** What a form-backed server action returns: success, or one message per field. */
export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; errors: FieldErrors };

const idSchema = z.string().min(1).max(64);

/**
 * Server action arguments come from the browser and can be anything. An ID must be a plain
 * string before it reaches a query, or a crafted object could act as a query filter.
 */
export function parseId(value: unknown): string {
  return idSchema.parse(value);
}

export function parseBoolean(value: unknown): boolean {
  return z.boolean().parse(value);
}

/** Reads one text field from a form. Missing or file fields read as an empty string. */
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
