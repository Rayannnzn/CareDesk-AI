import { Retell } from "retell-sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as inboundRoute } from "@/app/api/retell/inbound/route";
import { forClinic } from "@/server/clinic-scope";
import { prisma } from "@/server/db";
import { runTool, type ToolResult } from "@/server/retell/tools";
import { handleWebhook } from "@/server/retell/webhook";
import { deleteTestClinics } from "@/server/test-helpers";

// One active clinic with its own Retell agent, and a second clinic to prove calls cannot cross over.
const run = crypto.randomUUID().slice(0, 8);
const agentId = `agent_test_${run}`;
const clinicPhone = `+1202555${String(Math.floor(Math.random() * 100) + 200).padStart(4, "0")}`;
const weekday = { open: "09:00", close: "17:00" };
const everyDay = { mon: weekday, tue: weekday, wed: weekday, thu: weekday, fri: weekday, sat: weekday, sun: weekday };

let clinicId: string;
let otherClinicId: string;
let callCount = 0;

const AVERY = "+12025550181";
const JORDAN = "+12025550182";

function call(fromNumber: string | null, overrides: Record<string, unknown> = {}) {
  return {
    call_id: `call_${run}_${++callCount}`,
    agent_id: agentId,
    from_number: fromNumber,
    to_number: clinicPhone,
    direction: "inbound",
    start_timestamp: Date.now() - 60_000,
    ...overrides,
  };
}

function tool(name: string, callObject: ReturnType<typeof call>, args: Record<string, unknown> = {}) {
  return runTool({ name, call: callObject, args });
}

type Slot = { start_time: string; spoken: string };
async function freeSlots(callObject: ReturnType<typeof call>, service = "Exam"): Promise<Slot[]> {
  const result = await tool("check_availability", callObject, { service_name: service });
  expect(result.status).toBe("success");
  return result.slots as Slot[];
}

beforeAll(async () => {
  const base = {
    timezone: "America/New_York",
    businessHours: everyDay,
    minNoticeMinutes: 0,
    emergencyScript: "If this is life-threatening, hang up and call 911 now.",
    emergencyNumber: "+12025550191",
    transferNumber: "+12025550192",
    fallbackNumber: "+12025550193",
    active: true,
  };
  clinicId = (
    await prisma.clinic.create({
      data: { ...base, name: `[test] retell ${run}`, retellAgentId: agentId, retellPhoneNumber: clinicPhone },
    })
  ).id;
  otherClinicId = (await prisma.clinic.create({ data: { ...base, name: `[test] retell other ${run}` } })).id;
  await forClinic(clinicId).service.createMany({
    data: [
      { clinicId, name: "Exam", durationMinutes: 30 },
      { clinicId, name: "Filling", durationMinutes: 60 },
    ],
  });
});

afterAll(async () => {
  const appointments = await forClinic(clinicId).appointment.findMany({ select: { id: true } });
  await prisma.job.deleteMany({
    where: { OR: appointments.map(({ id }) => ({ payload: { path: ["appointmentId"], equals: id } })) },
  });
  await prisma.webhookEvent.deleteMany({ where: { provider: "retell", eventKey: { startsWith: `call_${run}_` } } });
  await deleteTestClinics([clinicId, otherClinicId]);
});

describe("which clinic a call belongs to", () => {
  it("refuses an agent that is not linked to an active clinic", async () => {
    const result = await runTool({
      name: "search_customer",
      call: call(AVERY, { agent_id: "agent_unknown" }),
      args: {},
    });
    expect(result.status).toBe("needs_human");
  });

  it("ignores a clinic ID supplied in the arguments", async () => {
    const phoneCall = call("+12025550183");
    const [slot] = await freeSlots(phoneCall);
    const booked = await tool("book_appointment", phoneCall, {
      service_name: "Exam",
      start_time: slot.start_time,
      first_name: "Riley",
      last_name: "Chen",
      clinic_id: otherClinicId,
      clinicId: otherClinicId,
    });
    expect(booked.status).toBe("success");
    const appointment = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.appointment_id as string } });
    expect(appointment.clinicId).toBe(clinicId);
    expect(await forClinic(otherClinicId).appointment.count()).toBe(0);
  });
});

describe("booking by phone", () => {
  let averyCall: ReturnType<typeof call>;
  let booked: ToolResult;
  let slots: Slot[];

  it("treats an unknown number as a new caller", async () => {
    averyCall = call(AVERY);
    expect(await tool("search_customer", averyCall)).toMatchObject({ status: "success", found: false });
  });

  it("names the clinic's services when asked for one it does not offer", async () => {
    const result = await tool("check_availability", averyCall, { service_name: "Root canal" });
    expect(result).toMatchObject({ status: "failed", services: ["Exam", "Filling"] });
  });

  it("says what is missing instead of acting on incomplete details", async () => {
    slots = await freeSlots(averyCall);
    const result = await tool("book_appointment", averyCall, {
      service_name: "Exam",
      start_time: slots[0].start_time,
      first_name: "Avery",
    });
    expect(result.status).toBe("failed");
    expect(result.message).toContain("last_name");
    expect(await forClinic(clinicId).appointment.count({ where: { customer: { phone: AVERY } } })).toBe(0);
  });

  it("books the slot, creates the customer, and records the outcome on the call", async () => {
    booked = await tool("book_appointment", averyCall, {
      service_name: "exam",
      start_time: slots[0].start_time,
      first_name: "Avery",
      last_name: "Stone",
    });
    expect(booked.status).toBe("success");
    expect(booked.message).toContain("Booked: Exam");

    const db = forClinic(clinicId);
    const appointment = await db.appointment.findUniqueOrThrow({
      where: { id: booked.appointment_id as string },
      include: { customer: true, call: true },
    });
    expect(appointment.startsAt.toISOString()).toBe(new Date(slots[0].start_time).toISOString());
    expect(appointment.customer).toMatchObject({ phone: AVERY, firstName: "Avery", lastName: "Stone" });
    expect(appointment.call).toMatchObject({ retellCallId: averyCall.call_id, outcome: "APPOINTMENT_BOOKED" });
  });

  it("returns the first result when the same request is sent again, without booking twice", async () => {
    const again = await tool("book_appointment", averyCall, {
      service_name: "exam",
      start_time: slots[0].start_time,
      first_name: "Avery",
      last_name: "Stone",
    });
    expect(again).toEqual(booked);
    expect(await forClinic(clinicId).appointment.count({ where: { customer: { phone: AVERY } } })).toBe(1);
  });

  it("tells another caller the slot is not booked for them", async () => {
    const result = await tool("book_appointment", call(JORDAN), {
      service_name: "Exam",
      start_time: slots[0].start_time,
      first_name: "Jordan",
      last_name: "Reyes",
    });
    expect(result.status).toBe("failed");
    expect(result.message).toContain("NOT booked");
  });

  it("needs a callback number when caller ID is hidden", async () => {
    const hidden = call(null);
    const [slot] = await freeSlots(hidden);
    const details = { service_name: "Exam", start_time: slot.start_time, first_name: "Sam", last_name: "Patel" };

    expect((await tool("book_appointment", hidden, details)).message).toContain("callback number");
    const withNumber = await tool("book_appointment", hidden, { ...details, callback_number: "(202) 555-0184" });
    expect(withNumber.status).toBe("success");
  });
});

describe("changing an appointment by phone", () => {
  let appointmentId: string;

  it("shows appointments only to the caller whose number and last name match", async () => {
    const wrongName = await tool("find_appointments", call(AVERY), { last_name: "Smith" });
    expect(wrongName).toMatchObject({ status: "needs_human" });
    expect(wrongName.appointments).toBeUndefined();

    // The right name from someone else's phone is not enough either.
    expect(await tool("find_appointments", call(JORDAN), { last_name: "Stone" })).toMatchObject({
      status: "needs_human",
    });

    const verified = await tool("find_appointments", call(AVERY), { last_name: " stone " });
    expect(verified.status).toBe("success");
    const appointments = verified.appointments as Array<{ appointment_id: string; service: string }>;
    expect(appointments).toHaveLength(1);
    expect(appointments[0].service).toBe("Exam");
    appointmentId = appointments[0].appointment_id;
  });

  it("will not let one caller cancel another caller's appointment", async () => {
    // Jordan is a real customer with a verified name, but the appointment is Avery's.
    const jordanCall = call(JORDAN);
    await tool("create_customer", jordanCall, { first_name: "Jordan", last_name: "Reyes" });
    const result = await tool("cancel_appointment", jordanCall, { appointment_id: appointmentId, last_name: "Reyes" });
    expect(result.status).toBe("failed");
    expect((await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).status).toBe("CONFIRMED");
  });

  it("moves, then cancels, the caller's own appointment", async () => {
    const phoneCall = call(AVERY);
    const slots = await freeSlots(phoneCall);
    const target = slots.at(-1) as Slot;

    const moved = await tool("reschedule_appointment", phoneCall, {
      appointment_id: appointmentId,
      last_name: "Stone",
      start_time: target.start_time,
    });
    expect(moved.status).toBe("success");
    const afterMove = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
    expect(afterMove.status).toBe("RESCHEDULED");
    expect(afterMove.startsAt.toISOString()).toBe(new Date(target.start_time).toISOString());

    const cancelled = await tool("cancel_appointment", phoneCall, {
      appointment_id: appointmentId,
      last_name: "Stone",
    });
    expect(cancelled.status).toBe("success");
    expect((await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).status).toBe("CANCELLED");
    const record = await prisma.call.findUniqueOrThrow({ where: { retellCallId: phoneCall.call_id } });
    expect(record.outcome).toBe("APPOINTMENT_CANCELLED");
  });
});

describe("handing the caller to a person", () => {
  it("returns the transfer number and records the reason", async () => {
    const phoneCall = call(AVERY);
    const result = await tool("request_handoff", phoneCall, { reason: "Billing question" });
    expect(result).toMatchObject({
      status: "success",
      transfer_number: "+12025550192",
      fallback_number: "+12025550193",
    });
    const record = await prisma.call.findUniqueOrThrow({ where: { retellCallId: phoneCall.call_id } });
    expect(record).toMatchObject({ handoffReason: "Billing question", outcome: "HUMAN_HANDOFF_REQUIRED" });
  });

  it("gives the fixed emergency script and alerts the team at once", async () => {
    const phoneCall = call(AVERY);
    const result = await tool("request_handoff", phoneCall, { reason: "Severe bleeding", emergency: true });
    expect(result.emergency_script).toBe("If this is life-threatening, hang up and call 911 now.");
    expect(result.transfer_number).toBe("+12025550191");

    const tasks = await forClinic(clinicId).task.findMany({ where: { source: "EMERGENCY" } });
    expect(tasks).toHaveLength(1);
    expect(tasks[0].urgent).toBe(true);
  });

  it("creates a callback task when the caller asks for a follow-up", async () => {
    const phoneCall = call(AVERY);
    await tool("request_follow_up", phoneCall, { reason: "Wants a quote for whitening" });
    const record = await prisma.call.findUniqueOrThrow({
      where: { retellCallId: phoneCall.call_id },
      include: { tasks: true },
    });
    expect(record.outcome).toBe("FOLLOW_UP_REQUIRED");
    expect(record.tasks.map((task) => task.source)).toEqual(["UNRESOLVED_INQUIRY"]);
  });
});

describe("call events", () => {
  const event = (name: string, callObject: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    handleWebhook({ event: name, call: callObject, ...extra });
  const record = (callObject: { call_id: string }) =>
    prisma.call.findUniqueOrThrow({ where: { retellCallId: callObject.call_id }, include: { tasks: true } });

  it("records a call when it starts", async () => {
    const phoneCall = call(AVERY);
    expect(await event("call_started", phoneCall)).toBe("processed");
    expect(await record(phoneCall)).toMatchObject({ status: "IN_PROGRESS", fromNumber: AVERY, clinicId });
  });

  it("treats a caller who leaves at once as a missed call, once, however often it is delivered", async () => {
    const start = Date.now() - 30_000;
    const phoneCall = call(JORDAN, {
      start_timestamp: start,
      end_timestamp: start + 5_000,
      disconnection_reason: "user_hangup",
    });
    expect(await event("call_ended", phoneCall)).toBe("processed");
    expect(await event("call_ended", phoneCall)).toBe("duplicate");

    const saved = await record(phoneCall);
    expect(saved).toMatchObject({ status: "ABANDONED", outcome: "FOLLOW_UP_REQUIRED", durationSeconds: 5 });
    expect(saved.tasks.map((task) => task.source)).toEqual(["MISSED_CALL"]);
  });

  it("creates no callback task when there is no number to call back", async () => {
    const start = Date.now() - 30_000;
    const phoneCall = call(null, {
      start_timestamp: start,
      end_timestamp: start + 4_000,
      disconnection_reason: "user_hangup",
    });
    await event("call_ended", phoneCall);
    const saved = await record(phoneCall);
    expect(saved.status).toBe("ABANDONED");
    expect(saved.tasks).toHaveLength(0);
  });

  it("marks a broken call as failed and asks the team to call back", async () => {
    const phoneCall = call(AVERY, {
      disconnection_reason: "error_llm_websocket_lost_connection",
      end_timestamp: Date.now(),
    });
    await event("call_ended", phoneCall);
    const saved = await record(phoneCall);
    expect(saved).toMatchObject({ status: "FAILED", outcome: "FOLLOW_UP_REQUIRED" });
    expect(saved.tasks.map((task) => task.source)).toEqual(["MISSED_CALL"]);
  });

  it("stores the transcript and summary, and takes Retell's verdict when no tool recorded one", async () => {
    const start = Date.now() - 120_000;
    const phoneCall = call(AVERY, {
      start_timestamp: start,
      end_timestamp: start + 60_000,
      disconnection_reason: "agent_hangup",
      transcript: "Agent: Hello.\nUser: What are your hours?",
      recording_url: "https://example.com/recording.wav",
    });
    await event("call_ended", phoneCall);
    expect(await record(phoneCall)).toMatchObject({ status: "COMPLETED", outcome: null, durationSeconds: 60 });

    await event("call_analyzed", {
      ...phoneCall,
      call_analysis: {
        call_summary: "Caller asked about opening hours.",
        call_successful: true,
        custom_analysis_data: { topic: "hours" },
      },
    });
    expect(await record(phoneCall)).toMatchObject({
      status: "COMPLETED",
      outcome: "INQUIRY_RESOLVED",
      summary: "Caller asked about opening hours.",
      extracted: { topic: "hours" },
      transcript: "Agent: Hello.\nUser: What are your hours?",
      recordingUrl: "https://example.com/recording.wav",
    });
  });

  it("treats an unresolved call the caller ended as missed", async () => {
    const start = Date.now() - 120_000;
    const phoneCall = call(AVERY, {
      start_timestamp: start,
      end_timestamp: start + 40_000,
      disconnection_reason: "user_hangup",
    });
    await event("call_ended", phoneCall);
    await event("call_analyzed", { ...phoneCall, call_analysis: { call_successful: false } });

    const saved = await record(phoneCall);
    expect(saved).toMatchObject({ status: "ABANDONED", outcome: "FOLLOW_UP_REQUIRED" });
    expect(saved.tasks.map((task) => task.source)).toEqual(["MISSED_CALL"]);
  });

  it("keeps the outcome a tool recorded during the call", async () => {
    const phoneCall = call(AVERY);
    await tool("request_follow_up", phoneCall, { reason: "Pricing question" });
    await event("call_ended", { ...phoneCall, disconnection_reason: "user_hangup", end_timestamp: Date.now() });
    await event("call_analyzed", { ...phoneCall, call_analysis: { call_successful: true } });
    expect((await record(phoneCall)).outcome).toBe("FOLLOW_UP_REQUIRED");
  });

  it("records a transfer that connected, and raises an urgent task for one that did not", async () => {
    const connected = call(AVERY);
    await event("transfer_bridged", connected, { transfer_destination: { number: "+12025550192" } });
    await event("call_ended", { ...connected, disconnection_reason: "call_transfer", end_timestamp: Date.now() });
    expect(await record(connected)).toMatchObject({
      status: "TRANSFERRED",
      transferredTo: "+12025550192",
      outcome: "HUMAN_HANDOFF_REQUIRED",
    });

    const dropped = call(AVERY);
    await tool("request_handoff", dropped, { reason: "Complaint about a bill" });
    await event("transfer_cancelled", dropped);
    const saved = await record(dropped);
    expect(saved.tasks).toHaveLength(1);
    expect(saved.tasks[0]).toMatchObject({
      source: "AI_ESCALATION",
      urgent: true,
      description: "Complaint about a bill",
    });
  });

  it("ignores events for an agent it does not know", async () => {
    expect(await event("call_ended", call(AVERY, { agent_id: "agent_unknown" }))).toBe("ignored");
  });
});

describe("request signatures", () => {
  const key = "test-retell-key";
  const post = async (body: string, signature: string | null) =>
    inboundRoute(
      new Request("http://localhost/api/retell/inbound", {
        method: "POST",
        body,
        headers: signature ? { "x-retell-signature": signature } : {},
      }),
    );
  const body = () =>
    JSON.stringify({ event: "call_inbound", call_inbound: { from_number: AVERY, to_number: clinicPhone } });

  it("refuses everything when no Retell key is configured", async () => {
    delete process.env.RETELL_API_KEY;
    expect((await post(body(), await Retell.sign(body(), key))).status).toBe(503);
  });

  it("refuses a missing, wrong or reused-on-another-body signature", async () => {
    process.env.RETELL_API_KEY = key;
    expect((await post(body(), null)).status).toBe(401);
    expect((await post(body(), await Retell.sign(body(), "another-key"))).status).toBe(401);
    const tampered = body().replace(clinicPhone, "+12025550999");
    expect((await post(tampered, await Retell.sign(body(), key))).status).toBe(401);
  });

  it("answers a signed inbound call with that clinic's details", async () => {
    process.env.RETELL_API_KEY = key;
    const response = await post(body(), await Retell.sign(body(), key));
    expect(response.status).toBe(200);
    const { call_inbound } = (await response.json()) as { call_inbound: { dynamic_variables: Record<string, string> } };
    expect(call_inbound.dynamic_variables).toMatchObject({
      clinic_name: `[test] retell ${run}`,
      services: "Exam (30 minutes), Filling (60 minutes)",
      transfer_number: "+12025550192",
      emergency_script: "If this is life-threatening, hang up and call 911 now.",
    });
    expect(call_inbound.dynamic_variables.opening_hours).toContain("Monday: 9:00 AM to 5:00 PM");
  });

  it("declines a call to a number that is not linked to an active clinic", async () => {
    process.env.RETELL_API_KEY = key;
    const unknown = JSON.stringify({ event: "call_inbound", call_inbound: { to_number: "+12025550998" } });
    const response = await post(unknown, await Retell.sign(unknown, key));
    expect(await response.json()).toEqual({ call_inbound: { reject: true } });
  });
});
