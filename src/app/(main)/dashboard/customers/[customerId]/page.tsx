import Link from "next/link";
import { notFound } from "next/navigation";

import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  APPOINTMENT_STATUS_LABELS,
  CALL_OUTCOME_LABELS,
  CALL_STATUS_LABELS,
  LEAD_SOURCE_LABELS,
  LEAD_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { forClinic } from "@/server/clinic-scope";
import { timezoneLabel } from "@/server/clinics/schema";
import { customerName } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { formatUsPhone } from "@/server/phone";
import { requireUser } from "@/server/session";
import { listAssignees } from "@/server/team/queries";
import { formatInZone } from "@/server/time";

import { NoClinic } from "../../_components/no-clinic";
import { TaskDialog } from "../../tasks/_components/task-dialog";
import { CustomerDialog } from "../_components/customer-dialog";

export const metadata: Metadata = { title: "Customer" };

/** How many of each kind of record the profile shows. The list screens have the rest. */
const RECENT = 10;

function Section({
  title,
  description,
  action,
  empty,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** Shown instead of the list when there is nothing to list. */
  empty: string | null;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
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

export default async function CustomerPage({ params }: { params: Promise<{ customerId: string }> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const { customerId } = await params;
  const [customer, assignees] = await Promise.all([
    forClinic(clinic.id).customer.findUnique({
      where: { id: customerId },
      include: {
        leads: {
          select: { id: true, status: true, source: true, createdAt: true, assignedTo: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: RECENT,
        },
        calls: {
          select: { id: true, startedAt: true, createdAt: true, status: true, outcome: true },
          orderBy: { createdAt: "desc" },
          take: RECENT,
        },
        appointments: {
          select: { id: true, startsAt: true, status: true, service: { select: { name: true } } },
          orderBy: { startsAt: "desc" },
          take: RECENT,
        },
        tasks: {
          select: { id: true, title: true, status: true, dueAt: true },
          orderBy: { createdAt: "desc" },
          take: RECENT,
        },
      },
    }),
    listAssignees(),
  ]);
  // Also covers a customer that belongs to a different clinic than the one selected.
  if (!customer) notFound();

  const zone = timezoneLabel(clinic.timezone);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link
          href="/dashboard/customers"
          className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1 text-sm"
        >
          <ChevronLeft className="size-4" /> Customers
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{customerName(customer)}</h1>
            <p className="text-muted-foreground text-sm tabular-nums">
              {formatUsPhone(customer.phone)}
              {customer.email && ` · ${customer.email}`}
            </p>
          </div>
          <CustomerDialog clinicId={clinic.id} customer={customer} />
        </div>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Internal notes</CardTitle>
        </CardHeader>
        <CardContent>
          <p className={customer.notes ? "text-sm whitespace-pre-wrap" : "text-muted-foreground text-sm"}>
            {customer.notes ?? "No notes yet."}
          </p>
        </CardContent>
      </Card>

      <Section
        title="Tasks"
        description={`Times are in clinic time (${zone}).`}
        action={<TaskDialog clinicId={clinic.id} timezoneLabel={zone} assignees={assignees} customerId={customer.id} />}
        empty={customer.tasks.length === 0 ? "No tasks for this customer." : null}
      >
        {customer.tasks.map((task) => (
          <Row key={task.id}>
            <span className="font-medium">{task.title}</span>
            <span className="flex items-center gap-2">
              {task.dueAt && <span className="tabular-nums">Due {formatInZone(task.dueAt, clinic.timezone)}</span>}
              <Badge variant="outline">{TASK_STATUS_LABELS[task.status]}</Badge>
            </span>
          </Row>
        ))}
      </Section>

      <Section title="Appointments" empty={customer.appointments.length === 0 ? "No appointments yet." : null}>
        {customer.appointments.map((appointment) => (
          <Row key={appointment.id}>
            <span>
              <span className="font-medium">{appointment.service.name}</span>
              <span className="tabular-nums"> · {formatInZone(appointment.startsAt, clinic.timezone)}</span>
            </span>
            <Badge variant="outline">{APPOINTMENT_STATUS_LABELS[appointment.status]}</Badge>
          </Row>
        ))}
      </Section>

      <Section title="Calls" empty={customer.calls.length === 0 ? "No calls yet." : null}>
        {customer.calls.map((call) => (
          <Row key={call.id}>
            <Link className="font-medium tabular-nums hover:underline" href={`/dashboard/calls/${call.id}`}>
              {formatInZone(call.startedAt ?? call.createdAt, clinic.timezone)}
            </Link>
            <span className="flex items-center gap-2">
              {call.outcome && <span>{CALL_OUTCOME_LABELS[call.outcome]}</span>}
              <Badge variant="outline">{CALL_STATUS_LABELS[call.status]}</Badge>
            </span>
          </Row>
        ))}
      </Section>

      <Section title="Leads" empty={customer.leads.length === 0 ? "No leads for this customer." : null}>
        {customer.leads.map((lead) => (
          <Row key={lead.id}>
            <span>
              <span className="font-medium">{LEAD_SOURCE_LABELS[lead.source]}</span>
              <span className="tabular-nums"> · {formatInZone(lead.createdAt, clinic.timezone, "date")}</span>
              {lead.assignedTo && ` · ${lead.assignedTo.name}`}
            </span>
            <Badge variant="outline">{LEAD_STATUS_LABELS[lead.status]}</Badge>
          </Row>
        ))}
      </Section>
    </div>
  );
}
