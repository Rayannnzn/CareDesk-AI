import { z } from "zod";

import type { CallOutcome, CallStatus, Clinic } from "@/generated/prisma/client";
import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { normalizeUsPhone } from "@/server/phone";

/** The parts of Retell's call object this platform uses. Unknown fields are ignored. */
export const retellCallSchema = z.object({
  call_id: z.string().min(1),
  agent_id: z.string().min(1),
  from_number: z.string().nullish(),
  to_number: z.string().nullish(),
  direction: z.string().nullish(),
  start_timestamp: z.number().nullish(),
  end_timestamp: z.number().nullish(),
  disconnection_reason: z.string().nullish(),
  transcript: z.string().nullish(),
  recording_url: z.string().nullish(),
  call_analysis: z
    .object({
      call_summary: z.string().nullish(),
      call_successful: z.boolean().nullish(),
      custom_analysis_data: z.record(z.string(), z.unknown()).nullish(),
    })
    .nullish(),
});

export type RetellCall = z.infer<typeof retellCallSchema>;

/**
 * Finds the clinic a call belongs to from the Retell agent that answered it. The agent ID
 * comes from Retell's signed request, so the AI cannot choose which clinic it acts for.
 * Inactive clinics are not served.
 */
export async function resolveClinic(agentId: string): Promise<Clinic | null> {
  const clinic = await prisma.clinic.findUnique({ where: { retellAgentId: agentId } });
  return clinic?.active ? clinic : null;
}

/** The caller's number in E.164, or null when caller ID is hidden or not a US number. */
export function callerPhone(call: RetellCall): string | null {
  return normalizeUsPhone(call.from_number ?? "");
}

/** Returns the platform's record for a Retell call, creating it on first sight. */
export async function ensureCall(clinicId: string, call: RetellCall) {
  const db = forClinic(clinicId);
  const phone = callerPhone(call);
  const customer = phone ? await db.customer.findFirst({ where: { phone }, select: { id: true } }) : null;

  const row = await db.call.upsert({
    where: { retellCallId: call.call_id },
    create: {
      clinicId,
      retellCallId: call.call_id,
      direction: call.direction === "outbound" ? "OUTBOUND" : "INBOUND",
      fromNumber: phone ?? call.from_number ?? "unknown",
      toNumber: call.to_number,
      startedAt: call.start_timestamp ? new Date(call.start_timestamp) : new Date(),
      status: "IN_PROGRESS",
      customerId: customer?.id,
    },
    update: {},
  });
  // A customer created during the call is linked as soon as they exist.
  if (!row.customerId && customer) {
    return db.call.update({ where: { id: row.id }, data: { customerId: customer.id } });
  }
  return row;
}

/** Reasons that mean the call broke rather than ended: Retell's `error_*` and telephony failures. */
const FAILURE_REASONS = new Set([
  "concurrency_limit_reached",
  "no_concurrency_fallback",
  "no_valid_payment",
  "credit_exhausted",
  "budget_reached",
  "dial_busy",
  "dial_failed",
  "dial_no_answer",
  "invalid_destination",
  "telephony_provider_permission_denied",
  "telephony_provider_unavailable",
  "sip_routing_error",
  "network_blocked",
  "registered_call_timeout",
]);

export function isFailure(reason: string | null | undefined): boolean {
  return Boolean(reason) && (FAILURE_REASONS.has(reason as string) || (reason as string).startsWith("error_"));
}

export function isTransfer(reason: string | null | undefined): boolean {
  return reason === "call_transfer" || reason === "transfer_bridged";
}

/** The caller ended it, or simply went quiet. */
export function endedByCaller(reason: string | null | undefined): boolean {
  return reason === "user_hangup" || reason === "inactivity";
}

/** A call the caller left within this many seconds, with nothing done, was abandoned. */
export const ABANDONED_WITHIN_SECONDS = 15;

export type CallUpdate = { status: CallStatus; outcome?: CallOutcome };
