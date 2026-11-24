import { z } from "zod";

import type { CallOutcome, CallStatus } from "@/generated/prisma/client";
import { audit } from "@/server/audit";
import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { createCallTask } from "@/server/tasks/call-tasks";

import {
  ABANDONED_WITHIN_SECONDS,
  callerPhone,
  endedByCaller,
  ensureCall,
  isFailure,
  isTransfer,
  type RetellCall,
  retellCallSchema,
} from "./calls";

/**
 * Handles Retell's call events (PRD 4.4, workflows A, E and F): keeps the call record up
 * to date, stores the transcript and summary, and creates a callback task for a missed call.
 *
 * Retell may deliver an event more than once. Each event is recorded by call and type, and
 * one that has already been processed is ignored. Every step below is also safe to repeat.
 */

const webhookSchema = z.object({
  event: z.string(),
  call: retellCallSchema,
  transfer_destination: z.object({ number: z.string().nullish() }).nullish(),
});

type Webhook = z.infer<typeof webhookSchema>;

const HANDLED = new Set(["call_started", "call_ended", "call_analyzed", "transfer_bridged", "transfer_cancelled"]);

async function onCallEnded(clinicId: string, call: RetellCall) {
  const db = forClinic(clinicId);
  const row = await ensureCall(clinicId, call);
  const reason = call.disconnection_reason;
  const startedAt = call.start_timestamp ? new Date(call.start_timestamp) : row.startedAt;
  const endedAt = call.end_timestamp ? new Date(call.end_timestamp) : new Date();
  const durationSeconds = startedAt ? Math.max(0, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000)) : null;

  let status: CallStatus = "COMPLETED";
  let outcome: CallOutcome | null = row.outcome;
  let missed: string | null = null;

  if (row.status === "TRANSFERRED" || isTransfer(reason)) {
    status = "TRANSFERRED";
    outcome ??= "HUMAN_HANDOFF_REQUIRED";
  } else if (isFailure(reason)) {
    status = "FAILED";
    outcome ??= "FOLLOW_UP_REQUIRED";
    missed = `The call failed (${reason}).`;
  } else if (
    !row.outcome &&
    endedByCaller(reason) &&
    durationSeconds !== null &&
    durationSeconds <= ABANDONED_WITHIN_SECONDS
  ) {
    // The caller left almost at once, before anything was done for them.
    status = "ABANDONED";
    outcome = "FOLLOW_UP_REQUIRED";
    missed = "The caller hung up before their request was handled.";
  }

  await db.call.update({
    where: { id: row.id },
    data: {
      status,
      outcome,
      startedAt,
      endedAt,
      durationSeconds,
      transcript: call.transcript ?? undefined,
      recordingUrl: call.recording_url ?? undefined,
    },
  });
  if (row.customerId) {
    await db.customer.update({ where: { id: row.customerId }, data: { lastInteractionAt: endedAt } });
  }
  if (missed) await createMissedCallTask(clinicId, row, call, missed);
}

/** Workflow E. Recovery only makes sense when there is a number to call back. */
async function createMissedCallTask(
  clinicId: string,
  row: { id: string; customerId: string | null },
  call: RetellCall,
  description: string,
) {
  if (!callerPhone(call)) return;
  await createCallTask(forClinic(clinicId), {
    clinicId,
    callId: row.id,
    customerId: row.customerId,
    source: "MISSED_CALL",
    title: "Call back missed caller",
    description,
  });
}

async function onCallAnalyzed(clinicId: string, call: RetellCall) {
  const db = forClinic(clinicId);
  const row = await ensureCall(clinicId, call);
  const analysis = call.call_analysis;

  // If the tools recorded what happened, that stands. Otherwise go by Retell's own verdict.
  let status = row.status;
  let outcome = row.outcome;
  let missed: string | null = null;
  if (!row.outcome && analysis?.call_successful === true) {
    outcome = "INQUIRY_RESOLVED";
  } else if (!row.outcome && analysis?.call_successful === false) {
    outcome = "FOLLOW_UP_REQUIRED";
    if (endedByCaller(call.disconnection_reason)) status = "ABANDONED";
    missed = "The caller's request was not resolved on the call.";
  }

  await db.call.update({
    where: { id: row.id },
    data: {
      status,
      outcome,
      summary: analysis?.call_summary ?? undefined,
      extracted: (analysis?.custom_analysis_data as object | null | undefined) ?? undefined,
      transcript: call.transcript ?? undefined,
      recordingUrl: call.recording_url ?? undefined,
    },
  });
  if (missed) await createMissedCallTask(clinicId, row, call, missed);
}

async function onTransferBridged(clinicId: string, event: Webhook) {
  const row = await ensureCall(clinicId, event.call);
  await forClinic(clinicId).call.update({
    where: { id: row.id },
    data: {
      status: "TRANSFERRED",
      outcome: row.outcome ?? "HUMAN_HANDOFF_REQUIRED",
      transferredTo: event.transfer_destination?.number ?? undefined,
    },
  });
}

/** Workflow F, step 5: a transfer that did not connect must not be lost. */
async function onTransferCancelled(clinicId: string, event: Webhook) {
  const row = await ensureCall(clinicId, event.call);
  await createCallTask(forClinic(clinicId), {
    clinicId,
    callId: row.id,
    customerId: row.customerId,
    source: "AI_ESCALATION",
    title: "Transfer failed: call the customer back",
    description: row.handoffReason ?? "The caller asked for a person and the transfer did not connect.",
    urgent: true,
  });
  await audit({
    actor: { type: "system" },
    action: "call.transfer_failed",
    clinicId,
    entityType: "Call",
    entityId: row.id,
  });
}

/** Handles one webhook delivery. `body` is the parsed, signature-checked request. */
export async function handleWebhook(body: unknown): Promise<"processed" | "duplicate" | "ignored"> {
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success || !HANDLED.has(parsed.data.event)) return "ignored";
  const event = parsed.data;

  // Unlike the tools, events are recorded even for a clinic that has since been deactivated.
  const clinic = await prisma.clinic.findUnique({
    where: { retellAgentId: event.call.agent_id },
    select: { id: true },
  });
  if (!clinic) {
    console.error(`[retell] event for agent ${event.call.agent_id}, which is not linked to a clinic`);
    return "ignored";
  }

  const key = { provider: "retell", eventKey: `${event.call.call_id}:${event.event}` };
  const record = await prisma.webhookEvent.upsert({
    where: { provider_eventKey: key },
    // Only what is needed to trace the event. The transcript lives on the call record.
    create: { ...key, payload: { event: event.event, disconnection_reason: event.call.disconnection_reason ?? null } },
    update: {},
  });
  if (record.processedAt) return "duplicate";

  try {
    if (event.event === "call_started") await ensureCall(clinic.id, event.call);
    else if (event.event === "call_ended") await onCallEnded(clinic.id, event.call);
    else if (event.event === "call_analyzed") await onCallAnalyzed(clinic.id, event.call);
    else if (event.event === "transfer_bridged") await onTransferBridged(clinic.id, event);
    else await onTransferCancelled(clinic.id, event);
  } catch (error) {
    // Left unprocessed, so Retell's retry of this event runs it again.
    await prisma.webhookEvent.update({
      where: { id: record.id },
      data: { error: (error instanceof Error ? error.message : String(error)).slice(0, 500) },
    });
    throw error;
  }
  await prisma.webhookEvent.update({ where: { id: record.id }, data: { processedAt: new Date(), error: null } });
  return "processed";
}
