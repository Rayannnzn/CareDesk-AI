import { z } from "zod";

import type { Call, CallOutcome, Clinic, Customer, TaskSource } from "@/generated/prisma/client";
import { ACTIVE_STATUSES, dayOf, findNextSlots } from "@/server/appointments/availability";
import { bookAppointment, cancelAppointment, rescheduleAppointment } from "@/server/appointments/booking";
import { audit } from "@/server/audit";
import { type ClinicDb, forClinic } from "@/server/clinic-scope";
import { findOrCreateCustomer } from "@/server/crm/customers";
import { prisma } from "@/server/db";
import { normalizeUsPhone } from "@/server/phone";
import { createCallTask as createTask } from "@/server/tasks/call-tasks";

import { callerPhone, ensureCall, type RetellCall, resolveClinic, retellCallSchema } from "./calls";
import { createHash } from "node:crypto";

/**
 * The tools the AI receptionist can call during a phone call (PRD 4.3).
 *
 * Rules every tool follows:
 * - The clinic comes from the Retell agent on the signed request, never from an argument.
 * - Arguments are validated here. The model's word is not trusted.
 * - The reply says plainly whether the action happened, and tells the AI what it may say.
 *   Nothing is reported as done unless it was written to the database.
 * - Tools that change something are safe to repeat: the same call with the same
 *   arguments returns the first result instead of acting twice.
 */

export type ToolResult = {
  /** "needs_human": stop and hand the caller to a person. "pending": the same request is still running. */
  status: "success" | "failed" | "needs_human" | "pending";
  /** Instructions for the AI: what happened and what it may tell the caller. */
  message: string;
  [key: string]: unknown;
};

interface ToolContext {
  clinic: Clinic;
  db: ClinicDb;
  call: Call;
  /** The caller's number from caller ID, or null when hidden or not a US number. */
  phone: string | null;
}

const NEEDS_HUMAN = "Do not guess. Apologise, and offer to transfer the caller or have the team call them back.";

const name = z.string().trim().min(1).max(80);
/** An empty string from the model means the caller gave no name. */
const optionalName = z
  .string()
  .trim()
  .max(80)
  .optional()
  .transform((value) => (value === "" ? undefined : value));
const optionalPhone = z.string().trim().max(30).optional();
const startTime = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

// ---------- helpers ----------

function spokenTime(instant: Date, timeZone: string): string {
  const date = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone });
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  return `${date.format(instant)} at ${time.format(instant)}`;
}

/** Compares names the way a person would on the phone: ignoring case, accents and punctuation. */
function sameName(a: string, b: string): boolean {
  const plain = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[^\p{L}]/gu, "")
      .toLowerCase();
  return plain(a) !== "" && plain(a) === plain(b);
}

async function setOutcome(context: ToolContext, outcome: CallOutcome) {
  await context.db.call.update({ where: { id: context.call.id }, data: { outcome } });
}

/** Creates a follow-up task for the team from this call. */
async function createCallTask(
  context: ToolContext,
  input: { source: TaskSource; title: string; description?: string; urgent?: boolean; customerId?: string | null },
) {
  await createTask(context.db, {
    clinicId: context.clinic.id,
    callId: context.call.id,
    ...input,
    customerId: input.customerId ?? context.call.customerId,
  });
}

/** The customer for this caller, creating the record if needed. Null when there is no usable number. */
async function resolveCustomer(
  context: ToolContext,
  input: { first_name?: string; last_name?: string; callback_number?: string },
): Promise<Customer | null> {
  // Caller ID wins. A number the caller reads out is only used when caller ID is hidden.
  const phone = context.phone ?? normalizeUsPhone(input.callback_number ?? "");
  if (!phone) return null;
  const customer = await findOrCreateCustomer(context.db, context.clinic.id, {
    phone,
    firstName: input.first_name ?? null,
    lastName: input.last_name ?? null,
  });
  if (context.call.customerId !== customer.id) {
    await context.db.call.update({ where: { id: context.call.id }, data: { customerId: customer.id } });
    context.call.customerId = customer.id;
  }
  await context.db.customer.update({ where: { id: customer.id }, data: { lastInteractionAt: new Date() } });
  return customer;
}

const NO_NUMBER: ToolResult = {
  status: "failed",
  message: "The caller's number is hidden. Ask for a callback number, then call this tool again with callback_number.",
};

/**
 * Before any appointment detail is read out or changed: the caller's number must match a
 * customer on file, and the last name they give must match that record (PRD 4.6).
 */
async function verifyCaller(context: ToolContext, lastName: string): Promise<Customer | null> {
  if (!context.phone) return null;
  const customer = await context.db.customer.findFirst({ where: { phone: context.phone } });
  if (!customer?.lastName || !sameName(customer.lastName, lastName)) return null;
  return customer;
}

const NOT_VERIFIED: ToolResult = {
  status: "needs_human",
  message:
    "The caller could not be matched to a customer record. Do not confirm, read out or change any appointment. " +
    "Offer to transfer them to the clinic.",
};

async function findService(context: ToolContext, serviceName: string) {
  const services = await context.db.service.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const wanted = serviceName.trim().toLowerCase();
  const match =
    services.find((service) => service.name.toLowerCase() === wanted) ??
    services.find(
      (service) => service.name.toLowerCase().includes(wanted) || wanted.includes(service.name.toLowerCase()),
    );
  return { match, names: services.map((service) => service.name) };
}

function unknownService(names: string[]): ToolResult {
  return {
    status: "failed",
    services: names,
    message: `That is not a service this clinic offers. The services are: ${names.join(", ") || "none set up yet"}. Ask which one the caller wants.`,
  };
}

// ---------- tools ----------

const tools = {
  /** Is this caller already a customer? Shares only their first name. */
  search_customer: {
    args: z.object({}),
    changesData: false,
    async run(context: ToolContext): Promise<ToolResult> {
      if (!context.phone) {
        return { status: "success", found: false, message: "Caller ID is hidden. Ask for the caller's name." };
      }
      const customer = await context.db.customer.findFirst({ where: { phone: context.phone } });
      if (!customer) return { status: "success", found: false, message: "New caller. Ask for their name." };
      return {
        status: "success",
        found: true,
        first_name: customer.firstName,
        message: "Returning caller. You may greet them by first name. Do not read out any other details.",
      };
    },
  },

  create_customer: {
    args: z.object({ first_name: name, last_name: name, callback_number: optionalPhone }),
    changesData: true,
    async run(context: ToolContext, args: { first_name: string; last_name: string; callback_number?: string }) {
      const customer = await resolveCustomer(context, args);
      if (!customer) return NO_NUMBER;
      return { status: "success", message: "The caller's details are saved." } satisfies ToolResult;
    },
  },

  /** Records interest from a caller who is not booking yet. */
  create_lead: {
    args: z.object({
      first_name: optionalName,
      last_name: optionalName,
      callback_number: optionalPhone,
      notes: z.string().trim().min(1).max(1000),
    }),
    changesData: true,
    async run(
      context: ToolContext,
      args: { first_name?: string; last_name?: string; callback_number?: string; notes: string },
    ): Promise<ToolResult> {
      const customer = await resolveCustomer(context, args);
      if (!customer) return NO_NUMBER;

      const open = await context.db.lead.findFirst({
        where: { customerId: customer.id, status: { in: ["NEW", "CONTACTED", "QUALIFIED", "APPOINTMENT_BOOKED"] } },
      });
      if (open) {
        await context.db.lead.update({
          where: { id: open.id },
          data: { notes: [open.notes, args.notes].filter(Boolean).join("\n"), lastContactAt: new Date() },
        });
      } else {
        await context.db.lead.create({
          data: { clinicId: context.clinic.id, customerId: customer.id, source: "INBOUND_CALL", notes: args.notes },
        });
      }
      await setOutcome(context, "LEAD_CAPTURED");
      return { status: "success", message: "The caller's interest is recorded. The team can follow up." };
    },
  },

  update_lead: {
    args: z.object({ notes: z.string().trim().max(1000).optional(), qualified: z.boolean().optional() }),
    changesData: true,
    async run(context: ToolContext, args: { notes?: string; qualified?: boolean }): Promise<ToolResult> {
      const lead = context.call.customerId
        ? await context.db.lead.findFirst({
            where: { customerId: context.call.customerId, status: { in: ["NEW", "CONTACTED", "QUALIFIED"] } },
            orderBy: { createdAt: "desc" },
          })
        : null;
      if (!lead) return { status: "failed", message: "There is no open lead for this caller. Use create_lead first." };

      await context.db.lead.update({
        where: { id: lead.id },
        data: {
          notes: args.notes ? [lead.notes, args.notes].filter(Boolean).join("\n") : undefined,
          status: args.qualified ? "QUALIFIED" : undefined,
          lastContactAt: new Date(),
        },
      });
      return { status: "success", message: "The lead is updated." };
    },
  },

  check_availability: {
    args: z.object({
      service_name: name,
      /** Clinic-local day to start looking from. Defaults to today. */
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    }),
    changesData: false,
    async run(context: ToolContext, args: { service_name: string; date?: string }): Promise<ToolResult> {
      const { match, names } = await findService(context, args.service_name);
      if (!match) return unknownService(names);

      const today = dayOf(new Date(), context.clinic.timezone);
      // A day in the past is treated as today.
      const fromDay = args.date && args.date > today ? args.date : today;
      const result = await findNextSlots(context.clinic.id, { serviceId: match.id, fromDay, days: 7, limit: 6 });
      if (!result.ok) {
        return { status: "needs_human", message: `The calendar cannot be checked right now. ${NEEDS_HUMAN}` };
      }
      if (result.slots.length === 0) {
        return {
          status: "success",
          service: match.name,
          slots: [],
          message: `There is nothing free for ${match.name} in the seven days from ${fromDay}. Offer to look at a later date.`,
        };
      }
      return {
        status: "success",
        service: match.name,
        slots: result.slots.map((slot) => ({
          start_time: slot.toISOString(),
          spoken: spokenTime(slot, context.clinic.timezone),
        })),
        message:
          "Offer two or three of these times. When the caller picks one, call book_appointment with that slot's exact start_time.",
      };
    },
  },

  book_appointment: {
    args: z.object({
      service_name: name,
      start_time: startTime,
      first_name: name,
      last_name: name,
      callback_number: optionalPhone,
    }),
    changesData: true,
    async run(
      context: ToolContext,
      args: { service_name: string; start_time: Date; first_name: string; last_name: string; callback_number?: string },
    ): Promise<ToolResult> {
      const { match, names } = await findService(context, args.service_name);
      if (!match) return unknownService(names);
      const customer = await resolveCustomer(context, args);
      if (!customer) return NO_NUMBER;

      const result = await bookAppointment({
        clinicId: context.clinic.id,
        customerId: customer.id,
        serviceId: match.id,
        startsAt: args.start_time,
        callId: context.call.id,
        actor: { type: "ai", id: context.call.retellCallId },
      });
      if (!result.ok) {
        if (result.reason === "SLOT_UNAVAILABLE") {
          return {
            status: "failed",
            message:
              "That time is not available. It is NOT booked. Do not tell the caller it is. " +
              "Call check_availability again and offer other times.",
          };
        }
        await createCallTask(context, {
          source: "BOOKING_FAILED",
          title: "Booking failed during a call",
          description: `The AI could not book ${match.name}. Reason: ${result.reason}.`,
          customerId: customer.id,
        });
        return { status: "needs_human", message: `The appointment is NOT booked. ${NEEDS_HUMAN}` };
      }

      await setOutcome(context, "APPOINTMENT_BOOKED");
      await context.db.lead.updateMany({
        where: { customerId: customer.id, status: { in: ["NEW", "CONTACTED", "QUALIFIED"] } },
        data: { status: "APPOINTMENT_BOOKED", lastContactAt: new Date() },
      });
      return {
        status: "success",
        appointment_id: result.appointment.id,
        message: `Booked: ${match.name} on ${spokenTime(result.appointment.startsAt, context.clinic.timezone)}. Confirm this to the caller and say a text confirmation is on its way.`,
      };
    },
  },

  /** Lists the caller's own upcoming appointments, after checking who they are. */
  find_appointments: {
    args: z.object({ last_name: name }),
    changesData: false,
    async run(context: ToolContext, args: { last_name: string }): Promise<ToolResult> {
      const customer = await verifyCaller(context, args.last_name);
      if (!customer) return NOT_VERIFIED;

      const appointments = await context.db.appointment.findMany({
        where: { customerId: customer.id, status: { in: [...ACTIVE_STATUSES] }, startsAt: { gt: new Date() } },
        include: { service: { select: { name: true } } },
        orderBy: { startsAt: "asc" },
        take: 5,
      });
      return {
        status: "success",
        appointments: appointments.map((appointment) => ({
          appointment_id: appointment.id,
          service: appointment.service.name,
          spoken: spokenTime(appointment.startsAt, context.clinic.timezone),
        })),
        message:
          appointments.length === 0
            ? "This caller has no upcoming appointments."
            : "Confirm with the caller which appointment they mean before changing anything.",
      };
    },
  },

  cancel_appointment: {
    args: z.object({ appointment_id: z.string().min(1).max(64), last_name: name }),
    changesData: true,
    async run(context: ToolContext, args: { appointment_id: string; last_name: string }): Promise<ToolResult> {
      const customer = await verifyCaller(context, args.last_name);
      if (!customer) return NOT_VERIFIED;
      // The appointment must be this caller's own.
      const own = await context.db.appointment.count({ where: { id: args.appointment_id, customerId: customer.id } });
      if (!own) return { status: "failed", message: "No such appointment for this caller. Use find_appointments." };

      const result = await cancelAppointment({
        clinicId: context.clinic.id,
        appointmentId: args.appointment_id,
        enforceNotice: true,
        actor: { type: "ai", id: context.call.retellCallId },
      });
      if (!result.ok) {
        if (result.reason === "TOO_LATE") {
          return {
            status: "needs_human",
            message:
              "It is too close to the appointment to cancel by phone. It is NOT cancelled. Offer to transfer the caller to the clinic.",
          };
        }
        return { status: "failed", message: "That appointment can no longer be cancelled. It is NOT cancelled." };
      }
      await setOutcome(context, "APPOINTMENT_CANCELLED");
      return {
        status: "success",
        message: `Cancelled: the appointment on ${spokenTime(result.appointment.startsAt, context.clinic.timezone)}. Confirm this to the caller and say a text confirmation is on its way.`,
      };
    },
  },

  reschedule_appointment: {
    args: z.object({ appointment_id: z.string().min(1).max(64), last_name: name, start_time: startTime }),
    changesData: true,
    async run(
      context: ToolContext,
      args: { appointment_id: string; last_name: string; start_time: Date },
    ): Promise<ToolResult> {
      const customer = await verifyCaller(context, args.last_name);
      if (!customer) return NOT_VERIFIED;
      const own = await context.db.appointment.count({ where: { id: args.appointment_id, customerId: customer.id } });
      if (!own) return { status: "failed", message: "No such appointment for this caller. Use find_appointments." };

      const result = await rescheduleAppointment({
        clinicId: context.clinic.id,
        appointmentId: args.appointment_id,
        startsAt: args.start_time,
        enforceNotice: true,
        actor: { type: "ai", id: context.call.retellCallId },
      });
      if (!result.ok) {
        if (result.reason === "SLOT_UNAVAILABLE") {
          return {
            status: "failed",
            message:
              "That new time is not available. The appointment has NOT moved. Call check_availability and offer other times.",
          };
        }
        if (result.reason === "TOO_LATE") {
          return {
            status: "needs_human",
            message:
              "It is too close to the appointment to move it by phone. It has NOT moved. Offer to transfer the caller to the clinic.",
          };
        }
        return { status: "needs_human", message: `The appointment has NOT moved. ${NEEDS_HUMAN}` };
      }
      await setOutcome(context, "APPOINTMENT_RESCHEDULED");
      return {
        status: "success",
        message: `Moved: the appointment is now on ${spokenTime(result.appointment.startsAt, context.clinic.timezone)}. Confirm this to the caller and say a text confirmation is on its way.`,
      };
    },
  },

  /** Asks the team to call the customer back. */
  request_follow_up: {
    args: z.object({ reason: z.string().trim().min(1).max(500), urgent: z.boolean().optional() }),
    changesData: true,
    async run(context: ToolContext, args: { reason: string; urgent?: boolean }): Promise<ToolResult> {
      await createCallTask(context, {
        source: "UNRESOLVED_INQUIRY",
        title: "Call the customer back",
        description: args.reason,
        urgent: args.urgent,
      });
      await setOutcome(context, "FOLLOW_UP_REQUIRED");
      return { status: "success", message: "The team has been asked to call back. Tell the caller to expect a call." };
    },
  },

  /**
   * Records why the caller needs a person, and returns where to send them. The transfer
   * itself is done by Retell's own transfer tool. In an emergency this also returns the
   * clinic's fixed script and puts an urgent task in front of the team.
   */
  request_handoff: {
    args: z.object({ reason: z.string().trim().min(1).max(500), emergency: z.boolean().optional() }),
    changesData: true,
    async run(context: ToolContext, args: { reason: string; emergency?: boolean }): Promise<ToolResult> {
      await context.db.call.update({
        where: { id: context.call.id },
        data: { handoffReason: args.reason, outcome: "HUMAN_HANDOFF_REQUIRED" },
      });
      await audit({
        actor: { type: "ai", id: context.call.retellCallId },
        action: args.emergency ? "call.emergency" : "call.handoff_requested",
        clinicId: context.clinic.id,
        entityType: "Call",
        entityId: context.call.id,
      });

      if (args.emergency) {
        await createCallTask(context, {
          source: "EMERGENCY",
          title: "Emergency call: contact the caller",
          description: "A caller described an emergency. Check they reached help.",
          urgent: true,
        });
        return {
          status: "success",
          emergency_script: context.clinic.emergencyScript,
          transfer_number: context.clinic.emergencyNumber ?? context.clinic.transferNumber,
          message:
            "Read emergency_script to the caller word for word. Do not add medical advice. " +
            "Then transfer the call. If the transfer fails, repeat the 911 instruction and say the clinic has been alerted.",
        };
      }

      if (!context.clinic.transferNumber) {
        await createCallTask(context, {
          source: "AI_ESCALATION",
          title: "Caller asked for a person",
          description: args.reason,
        });
        return {
          status: "failed",
          message:
            "No one can take a transfer right now. Do not say you are transferring. " +
            "Tell the caller the team will call them back, and confirm the best number.",
        };
      }
      return {
        status: "success",
        transfer_number: context.clinic.transferNumber,
        fallback_number: context.clinic.fallbackNumber,
        message:
          "Tell the caller you are connecting them, then transfer the call. Say it is connected only once it is. " +
          "If the transfer fails, try the fallback number. If that fails too, say so and call request_follow_up.",
      };
    },
  },
} as const;

type ToolName = keyof typeof tools;

// ---------- dispatch ----------

const requestSchema = z.object({
  name: z.string(),
  call: retellCallSchema,
  args: z.record(z.string(), z.unknown()).default({}),
});

/** Sorted keys, so the same arguments always produce the same key. */
function stableJson(value: Record<string, unknown>): string {
  return JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))));
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

/**
 * Runs a data-changing tool once per (call, tool, arguments). A repeat returns the first
 * successful result. Failures are not remembered, so a retry after a fault runs again.
 */
async function once(
  context: ToolContext,
  tool: string,
  args: Record<string, unknown>,
  run: () => Promise<ToolResult>,
): Promise<ToolResult> {
  const key = createHash("sha256")
    .update(`${context.call.retellCallId}:${tool}:${stableJson(args)}`)
    .digest("hex");
  try {
    await prisma.toolCall.create({ data: { key, clinicId: context.clinic.id, tool } });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const first = await prisma.toolCall.findUnique({ where: { key } });
    if (first?.response) return first.response as ToolResult;
    return {
      status: "pending",
      message: "That request is still being processed. Do not tell the caller it is done. Wait a moment and try again.",
    };
  }

  try {
    const result = await run();
    if (result.status === "success") {
      await prisma.toolCall.update({ where: { key }, data: { response: result as object } });
    } else {
      await prisma.toolCall.delete({ where: { key } });
    }
    return result;
  } catch (error) {
    await prisma.toolCall.deleteMany({ where: { key } });
    throw error;
  }
}

/** Handles one tool request from Retell. `body` is the parsed, signature-checked request. */
export async function runTool(body: unknown): Promise<ToolResult> {
  const request = requestSchema.safeParse(body);
  if (!request.success) return { status: "failed", message: "The request was malformed." };
  const { name: toolName, call, args } = request.data;

  if (!Object.hasOwn(tools, toolName)) return { status: "failed", message: `There is no tool called ${toolName}.` };
  const tool = tools[toolName as ToolName];

  const clinic = await resolveClinic(call.agent_id);
  if (!clinic) {
    console.error(`[retell] tool call from agent ${call.agent_id}, which is not linked to an active clinic`);
    return { status: "needs_human", message: `This line is not set up yet. ${NEEDS_HUMAN}` };
  }

  const parsed = tool.args.safeParse(args);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "arguments")))].join(", ");
    return {
      status: "failed",
      message: `Missing or invalid: ${fields}. Nothing was done. Ask the caller for it, then call the tool again.`,
    };
  }

  try {
    const context: ToolContext = {
      clinic,
      db: forClinic(clinic.id),
      call: await ensureCall(clinic.id, call as RetellCall),
      phone: callerPhone(call as RetellCall),
    };
    // Each tool's `run` takes the arguments its own schema produced.
    const run = () => (tool.run as (context: ToolContext, args: unknown) => Promise<ToolResult>)(context, parsed.data);
    return tool.changesData ? await once(context, toolName, args, run) : await run();
  } catch (error) {
    console.error(`[retell] tool ${toolName} failed`, error instanceof Error ? error.name : "unknown error");
    return { status: "needs_human", message: `Something went wrong and nothing was done. ${NEEDS_HUMAN}` };
  }
}

/** Tool names and whether each changes data, for the agent setup guide and tests. */
export const TOOL_NAMES = Object.keys(tools) as ToolName[];
