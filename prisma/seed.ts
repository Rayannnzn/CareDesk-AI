// Seeds the first Platform Admin and one demo clinic with fake data.
// Run with `npm run db:seed`. Safe to run more than once.

import { auth, ROLE_ADMIN } from "@/server/auth";
import { forClinic } from "@/server/clinic-scope";
import type { BusinessHours } from "@/server/clinics/business-hours";
import { prisma } from "@/server/db";

import { randomBytes } from "node:crypto";

const DEMO_CLINIC_NAME = "Bright Smile Dental (Demo)";

const weekdayHours = { open: "09:00", close: "17:00" };
const businessHours: BusinessHours = {
  mon: weekdayHours,
  tue: weekdayHours,
  wed: weekdayHours,
  thu: weekdayHours,
  fri: weekdayHours,
  sat: null,
  sun: null,
};

/** The next Monday at 00:00 UTC, so demo appointments always fall in the future on weekdays. */
function nextMonday(): Date {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + ((8 - date.getUTCDay()) % 7 || 7));
  return date;
}

function at(base: Date, dayOffset: number, hourUtc: number, minutes = 0): Date {
  return new Date(base.getTime() + dayOffset * 86_400_000 + hourUtc * 3_600_000 + minutes * 60_000);
}

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@caredesk.local";
  if (await prisma.user.findUnique({ where: { email } })) {
    console.log(`Admin ${email} already exists.`);
    return;
  }
  const generated = !process.env.SEED_ADMIN_PASSWORD;
  const password = process.env.SEED_ADMIN_PASSWORD || randomBytes(18).toString("base64url");
  await auth.api.createUser({ body: { email, password, name: "Platform Admin", role: ROLE_ADMIN } });
  console.log(`Created admin ${email}.`);
  if (generated) console.log(`Generated password (shown once, change it after first login): ${password}`);
}

async function seedDemoClinic() {
  if (await prisma.clinic.findFirst({ where: { name: DEMO_CLINIC_NAME } })) {
    console.log("Demo clinic already exists.");
    return;
  }

  // All names, numbers and addresses below are fake. 555-01xx numbers are reserved for fiction.
  const clinic = await prisma.clinic.create({
    data: {
      name: DEMO_CLINIC_NAME,
      address: "100 Example Street, Springfield, VA 22150",
      phone: "+12025550100",
      email: "frontdesk@example.com",
      timezone: "America/New_York",
      businessHours,
      instructions: "We do not accept walk-ins. New patients should arrive 10 minutes early.",
      emergencyScript:
        "If this is a life-threatening emergency, please hang up and call 911 now. " +
        "Otherwise, stay on the line and I will connect you to the clinic.",
      emergencyNumber: "+12025550101",
      transferNumber: "+12025550102",
      fallbackNumber: "+12025550103",
      reportRecipients: ["frontdesk@example.com"],
    },
  });
  const db = forClinic(clinic.id);
  const clinicId = clinic.id;

  const [cleaning, exam, filling] = await db.service.createManyAndReturn({
    data: [
      { clinicId, name: "Cleaning", durationMinutes: 30 },
      { clinicId, name: "Exam", durationMinutes: 30 },
      { clinicId, name: "Filling", durationMinutes: 60 },
      { clinicId, name: "Whitening", durationMinutes: 60 },
    ],
  });

  const [avery, jordan, sam, riley, casey] = await db.customer.createManyAndReturn({
    data: [
      { clinicId, firstName: "Avery", lastName: "Stone", phone: "+12025550111", email: "avery@example.com" },
      { clinicId, firstName: "Jordan", lastName: "Reyes", phone: "+12025550112" },
      { clinicId, firstName: "Sam", lastName: "Patel", phone: "+12025550113", email: "sam@example.com" },
      { clinicId, firstName: "Riley", lastName: "Chen", phone: "+12025550114" },
      { clinicId, firstName: "Casey", lastName: "Morgan", phone: "+12025550115" },
    ],
  });

  const [, jordanLead] = await db.lead.createManyAndReturn({
    data: [
      { clinicId, customerId: avery.id, source: "INBOUND_CALL", status: "APPOINTMENT_BOOKED" },
      { clinicId, customerId: jordan.id, source: "INBOUND_CALL", status: "NEW", notes: "Asked about whitening." },
      { clinicId, customerId: sam.id, source: "MANUAL", status: "CONTACTED" },
    ],
  });

  const now = Date.now();
  const [bookedCall, , missedCall] = await db.call.createManyAndReturn({
    data: [
      {
        clinicId,
        customerId: avery.id,
        retellCallId: `seed_${clinicId}_1`,
        fromNumber: avery.phone,
        toNumber: clinic.phone,
        startedAt: new Date(now - 26 * 3_600_000),
        endedAt: new Date(now - 26 * 3_600_000 + 185_000),
        durationSeconds: 185,
        status: "COMPLETED",
        outcome: "APPOINTMENT_BOOKED",
        summary: "Caller booked a cleaning for next week.",
        transcript: "Agent: Thank you for calling Bright Smile Dental...\nCaller: I would like to book a cleaning.",
      },
      {
        clinicId,
        customerId: sam.id,
        retellCallId: `seed_${clinicId}_2`,
        fromNumber: sam.phone,
        toNumber: clinic.phone,
        startedAt: new Date(now - 20 * 3_600_000),
        endedAt: new Date(now - 20 * 3_600_000 + 74_000),
        durationSeconds: 74,
        status: "COMPLETED",
        outcome: "INQUIRY_RESOLVED",
        summary: "Caller asked about opening hours.",
      },
      {
        clinicId,
        customerId: riley.id,
        retellCallId: `seed_${clinicId}_3`,
        fromNumber: riley.phone,
        toNumber: clinic.phone,
        startedAt: new Date(now - 5 * 3_600_000),
        endedAt: new Date(now - 5 * 3_600_000 + 12_000),
        durationSeconds: 12,
        status: "ABANDONED",
        outcome: "FOLLOW_UP_REQUIRED",
        summary: "Caller hung up before stating a request.",
      },
      {
        clinicId,
        customerId: casey.id,
        retellCallId: `seed_${clinicId}_4`,
        fromNumber: casey.phone,
        toNumber: clinic.phone,
        startedAt: new Date(now - 2 * 3_600_000),
        endedAt: new Date(now - 2 * 3_600_000 + 96_000),
        durationSeconds: 96,
        status: "TRANSFERRED",
        outcome: "HUMAN_HANDOFF_REQUIRED",
        transferredTo: clinic.transferNumber,
        handoffReason: "Caller asked to speak to a person about a billing question.",
      },
    ],
  });

  const monday = nextMonday();
  await db.appointment.createMany({
    data: [
      // 14:00 UTC is 09:00 or 10:00 in New York, depending on daylight saving.
      {
        clinicId,
        customerId: avery.id,
        serviceId: cleaning.id,
        callId: bookedCall.id,
        startsAt: at(monday, 0, 15),
        endsAt: at(monday, 0, 15, 30),
      },
      { clinicId, customerId: sam.id, serviceId: exam.id, startsAt: at(monday, 1, 16), endsAt: at(monday, 1, 16, 30) },
      { clinicId, customerId: casey.id, serviceId: filling.id, startsAt: at(monday, 2, 18), endsAt: at(monday, 2, 19) },
    ],
  });

  await db.task.createMany({
    data: [
      {
        clinicId,
        title: "Call back missed caller",
        source: "MISSED_CALL",
        customerId: riley.id,
        callId: missedCall.id,
        dueAt: new Date(now + 4 * 3_600_000),
      },
      {
        clinicId,
        title: "Follow up on whitening inquiry",
        source: "LEAD_FOLLOW_UP",
        status: "IN_PROGRESS",
        customerId: jordan.id,
        leadId: jordanLead.id,
        dueAt: new Date(now + 24 * 3_600_000),
      },
      {
        clinicId,
        title: "Confirm insurance details",
        status: "COMPLETED",
        customerId: sam.id,
        completedAt: new Date(now - 3_600_000),
      },
    ],
  });

  console.log(`Created demo clinic "${DEMO_CLINIC_NAME}" with fake services, customers, calls and tasks.`);
}

async function main() {
  await seedAdmin();
  await seedDemoClinic();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
