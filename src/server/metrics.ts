import { Temporal } from "temporal-polyfill";

import { ACTIVE_STATUSES, dayOf } from "@/server/appointments/availability";
import { forClinic } from "@/server/clinic-scope";
import { param, type SearchParams } from "@/server/pagination";
import { dayRangeUtc } from "@/server/time";

/** The figures on the overview and in the clinic report (PRD 1.4 and 4.8). All for one clinic. */
export interface ClinicMetrics {
  calls: {
    total: number;
    completed: number;
    abandoned: number;
    failed: number;
    transferred: number;
    /** Abandoned plus failed: the PRD's "missed" calls. */
    missed: number;
    /** Calls that ended with an appointment booked. */
    booked: number;
    /** Calls that needed a person. */
    handoffs: number;
  };
  /** Leads created in the period, and what has become of them. */
  leads: { total: number; new: number; converted: number };
  /** Appointments made in the period, plus everything still ahead. */
  appointments: { total: number; confirmed: number; cancelled: number; upcoming: number };
  /** Callback tasks raised for missed calls in the period, and how many the team completed. */
  missedCallTasks: { total: number; recovered: number };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_DAYS = 30;

/**
 * The reporting period from the URL (`from` and `to`, clinic-local days, both inclusive).
 * Defaults to the last 30 days.
 */
export function reportPeriod(searchParams: SearchParams, timeZone: string, now = new Date()) {
  const today = dayOf(now, timeZone);
  const to = DAY.test(param(searchParams, "to")) ? param(searchParams, "to") : today;
  const from = DAY.test(param(searchParams, "from"))
    ? param(searchParams, "from")
    : Temporal.PlainDate.from(to)
        .subtract({ days: DEFAULT_DAYS - 1 })
        .toString();
  return { from, to, range: dayRangeUtc(from, to, timeZone) };
}

/** A share as a whole percentage, or null when there is nothing to divide by. */
export function percent(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

export async function getClinicMetrics(
  clinicId: string,
  range: { gte?: Date; lt?: Date },
  now = new Date(),
): Promise<ClinicMetrics> {
  const db = forClinic(clinicId);
  const created = { createdAt: range };

  const [callsByStatus, booked, handoffs, leadsByStatus, appointmentsByStatus, upcoming, missedTasks, recovered] =
    await Promise.all([
      db.call.groupBy({ by: ["status"], where: created, _count: true }),
      db.call.count({ where: { ...created, outcome: "APPOINTMENT_BOOKED" } }),
      db.call.count({ where: { ...created, outcome: "HUMAN_HANDOFF_REQUIRED" } }),
      db.lead.groupBy({ by: ["status"], where: created, _count: true }),
      db.appointment.groupBy({ by: ["status"], where: created, _count: true }),
      db.appointment.count({ where: { status: { in: [...ACTIVE_STATUSES] }, startsAt: { gt: now } } }),
      db.task.count({ where: { ...created, source: "MISSED_CALL" } }),
      db.task.count({ where: { ...created, source: "MISSED_CALL", status: "COMPLETED" } }),
    ]);

  const count = (rows: Array<{ status: string; _count: number }>, ...statuses: string[]) =>
    rows.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count, 0);
  const total = (rows: Array<{ _count: number }>) => rows.reduce((sum, row) => sum + row._count, 0);

  const abandoned = count(callsByStatus, "ABANDONED");
  const failed = count(callsByStatus, "FAILED");
  return {
    calls: {
      total: total(callsByStatus),
      completed: count(callsByStatus, "COMPLETED"),
      abandoned,
      failed,
      transferred: count(callsByStatus, "TRANSFERRED"),
      missed: abandoned + failed,
      booked,
      handoffs,
    },
    leads: {
      total: total(leadsByStatus),
      new: count(leadsByStatus, "NEW"),
      converted: count(leadsByStatus, "CONVERTED"),
    },
    appointments: {
      total: total(appointmentsByStatus),
      // A rescheduled appointment is still a confirmed booking, at a new time.
      confirmed: count(appointmentsByStatus, "CONFIRMED", "RESCHEDULED"),
      cancelled: count(appointmentsByStatus, "CANCELLED"),
      upcoming,
    },
    missedCallTasks: { total: missedTasks, recovered },
  };
}

/** The metrics as labelled rows, shared by the report page and the CSV export. */
export function metricRows(metrics: ClinicMetrics): Array<{ group: string; label: string; value: string }> {
  const share = (part: number, whole: number) => {
    const value = percent(part, whole);
    return value === null ? "n/a" : `${value}%`;
  };
  const { calls, leads, appointments, missedCallTasks } = metrics;
  return [
    { group: "Calls", label: "Calls handled by the AI", value: String(calls.total) },
    { group: "Calls", label: "Completed", value: String(calls.completed) },
    { group: "Calls", label: "Abandoned", value: String(calls.abandoned) },
    { group: "Calls", label: "Failed", value: String(calls.failed) },
    { group: "Calls", label: "Missed (abandoned plus failed)", value: String(calls.missed) },
    { group: "Calls", label: "Share of calls missed", value: share(calls.missed, calls.total) },
    { group: "Calls", label: "Share of calls completed", value: share(calls.completed, calls.total) },
    { group: "Calls", label: "Share of calls failed", value: share(calls.failed, calls.total) },
    { group: "Calls", label: "Handed to a person", value: String(calls.handoffs) },
    { group: "Calls", label: "Share handed to a person", value: share(calls.handoffs, calls.total) },
    { group: "Calls", label: "Share of calls that booked an appointment", value: share(calls.booked, calls.total) },
    { group: "Missed calls", label: "Callback tasks raised", value: String(missedCallTasks.total) },
    { group: "Missed calls", label: "Callbacks completed", value: String(missedCallTasks.recovered) },
    {
      group: "Missed calls",
      label: "Missed-call recovery rate",
      value: share(missedCallTasks.recovered, missedCallTasks.total),
    },
    { group: "Leads", label: "Leads captured", value: String(leads.total) },
    { group: "Leads", label: "Still new", value: String(leads.new) },
    { group: "Leads", label: "Converted", value: String(leads.converted) },
    { group: "Appointments", label: "Appointments booked", value: String(appointments.total) },
    { group: "Appointments", label: "Confirmed", value: String(appointments.confirmed) },
    { group: "Appointments", label: "Cancelled", value: String(appointments.cancelled) },
    { group: "Appointments", label: "Upcoming (all dates)", value: String(appointments.upcoming) },
  ];
}
