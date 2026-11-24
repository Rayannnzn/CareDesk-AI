import Link from "next/link";

import {
  CalendarCheck,
  FileText,
  type LucideIcon,
  PhoneCall,
  PhoneForwarded,
  PhoneMissed,
  PhoneOutgoing,
  UserPlus,
} from "lucide-react";
import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CALL_STATUS_LABELS, LEAD_STATUS_LABELS } from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { ACTIVE_STATUSES } from "@/server/appointments/availability";
import { forClinic } from "@/server/clinic-scope";
import { timezoneLabel } from "@/server/clinics/schema";
import { customerName } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { getClinicMetrics, percent, reportPeriod } from "@/server/metrics";
import type { SearchParams } from "@/server/pagination";
import { formatUsPhone } from "@/server/phone";
import { requireUser } from "@/server/session";
import { formatInZone } from "@/server/time";

import { ListDateFilter } from "../_components/list/list-controls";
import { NoClinic } from "../_components/no-clinic";

export const metadata: Metadata = { title: "Overview" };

const RECENT = 5;

function Metric({ icon: Icon, label, value, note }: { icon: LucideIcon; label: string; value: string; note: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <div className="bg-muted text-muted-foreground flex size-7 items-center justify-center rounded-lg border">
            <Icon className="size-4" />
          </div>
        </CardTitle>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <div className="text-3xl leading-none font-medium tracking-tight tabular-nums">{value}</div>
        <p className="text-muted-foreground text-sm">{note}</p>
      </CardContent>
    </Card>
  );
}

function Panel({
  title,
  href,
  empty,
  children,
}: {
  title: string;
  href: string;
  /** Shown instead of the list when there is nothing to list. */
  empty: string | null;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>{title}</CardTitle>
        <CardAction>
          <Link className="text-sm font-medium hover:underline" href={href}>
            View all
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="text-muted-foreground text-sm">{empty}</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">{children}</ul>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <li className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">{children}</li>;
}

const share = (part: number, whole: number) => {
  const value = percent(part, whole);
  return value === null ? "n/a" : `${value}%`;
};

export default async function OverviewPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const period = reportPeriod(await searchParams, clinic.timezone);
  const db = forClinic(clinic.id);
  const now = new Date();
  const [metrics, calls, leads, appointments, tasks] = await Promise.all([
    getClinicMetrics(clinic.id, period.range, now),
    db.call.findMany({
      select: {
        id: true,
        fromNumber: true,
        startedAt: true,
        createdAt: true,
        status: true,
        customer: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: RECENT,
    }),
    db.lead.findMany({
      select: { id: true, status: true, createdAt: true, customer: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" },
      take: RECENT,
    }),
    db.appointment.findMany({
      where: { status: { in: [...ACTIVE_STATUSES] }, startsAt: { gt: now } },
      select: {
        id: true,
        startsAt: true,
        service: { select: { name: true } },
        customer: { select: { firstName: true, lastName: true } },
      },
      orderBy: { startsAt: "asc" },
      take: RECENT,
    }),
    db.task.findMany({
      where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
      select: { id: true, title: true, urgent: true, dueAt: true },
      orderBy: [{ urgent: "desc" }, { dueAt: { sort: "asc", nulls: "last" } }],
      take: RECENT,
    }),
  ]);
  const { calls: callMetrics, missedCallTasks } = metrics;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{clinic.name}</h1>
          <p className="text-muted-foreground text-sm">
            Figures for the chosen period. Times are in clinic time ({timezoneLabel(clinic.timezone)}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ListDateFilter name="from" label="From" fallback={period.from} />
          <ListDateFilter name="to" label="To" fallback={period.to} />
          <Button variant="outline" size="sm" asChild>
            <Link href={`/dashboard/report?from=${period.from}&to=${period.to}`}>
              <FileText /> Clinic report
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          icon={PhoneCall}
          label="Calls handled by the AI"
          value={String(callMetrics.total)}
          note={`${callMetrics.completed} completed, ${callMetrics.transferred} transferred`}
        />
        <Metric
          icon={PhoneMissed}
          label="Missed calls"
          value={String(callMetrics.missed)}
          note={`${share(callMetrics.missed, callMetrics.total)} of calls: ${callMetrics.abandoned} abandoned, ${callMetrics.failed} failed`}
        />
        <Metric
          icon={PhoneOutgoing}
          label="Missed-call recovery"
          value={share(missedCallTasks.recovered, missedCallTasks.total)}
          note={`${missedCallTasks.recovered} of ${missedCallTasks.total} callbacks completed`}
        />
        <Metric
          icon={PhoneForwarded}
          label="Handed to a person"
          value={String(callMetrics.handoffs)}
          note={`${share(callMetrics.handoffs, callMetrics.total)} of calls`}
        />
        <Metric
          icon={UserPlus}
          label="Leads captured"
          value={String(metrics.leads.total)}
          note={`${metrics.leads.new} still new, ${metrics.leads.converted} converted`}
        />
        <Metric
          icon={CalendarCheck}
          label="Appointments booked"
          value={String(metrics.appointments.total)}
          note={`${metrics.appointments.confirmed} confirmed, ${metrics.appointments.cancelled} cancelled`}
        />
        <Metric
          icon={PhoneCall}
          label="Calls that booked"
          value={share(callMetrics.booked, callMetrics.total)}
          note={`${callMetrics.booked} ${callMetrics.booked === 1 ? "call" : "calls"} ended with a booking`}
        />
        <Metric
          icon={CalendarCheck}
          label="Upcoming appointments"
          value={String(metrics.appointments.upcoming)}
          note="From now on, whatever the period"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Recent calls" href="/dashboard/calls" empty={calls.length === 0 ? "No calls yet." : null}>
          {calls.map((call) => (
            <Row key={call.id}>
              <Link className="font-medium hover:underline" href={`/dashboard/calls/${call.id}`}>
                {call.customer ? customerName(call.customer) : formatUsPhone(call.fromNumber)}
              </Link>
              <span className="flex items-center gap-2">
                <span className="text-muted-foreground tabular-nums">
                  {formatInZone(call.startedAt ?? call.createdAt, clinic.timezone)}
                </span>
                <Badge variant="outline">{CALL_STATUS_LABELS[call.status]}</Badge>
              </span>
            </Row>
          ))}
        </Panel>

        <Panel
          title="Pending follow-up tasks"
          href="/dashboard/tasks"
          empty={tasks.length === 0 ? "Nothing waiting." : null}
        >
          {tasks.map((task) => (
            <Row key={task.id}>
              <span className="flex items-center gap-2 font-medium">
                {task.title}
                {task.urgent && <Badge variant="destructive">Urgent</Badge>}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {task.dueAt ? `Due ${formatInZone(task.dueAt, clinic.timezone)}` : "No due date"}
              </span>
            </Row>
          ))}
        </Panel>

        <Panel
          title="Upcoming appointments"
          href="/dashboard/appointments"
          empty={appointments.length === 0 ? "Nothing booked." : null}
        >
          {appointments.map((appointment) => (
            <Row key={appointment.id}>
              <span>
                <span className="font-medium">{customerName(appointment.customer)}</span>
                <span className="text-muted-foreground"> · {appointment.service.name}</span>
              </span>
              <span className="text-muted-foreground tabular-nums">
                {formatInZone(appointment.startsAt, clinic.timezone)}
              </span>
            </Row>
          ))}
        </Panel>

        <Panel title="Recent leads" href="/dashboard/leads" empty={leads.length === 0 ? "No leads yet." : null}>
          {leads.map((lead) => (
            <Row key={lead.id}>
              <span className="font-medium">{customerName(lead.customer)}</span>
              <span className="flex items-center gap-2">
                <span className="text-muted-foreground tabular-nums">
                  {formatInZone(lead.createdAt, clinic.timezone, "date")}
                </span>
                <Badge variant="outline">{LEAD_STATUS_LABELS[lead.status]}</Badge>
              </span>
            </Row>
          ))}
        </Panel>
      </div>
    </div>
  );
}
