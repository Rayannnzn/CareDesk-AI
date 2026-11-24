import Link from "next/link";
import { notFound } from "next/navigation";

import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APPOINTMENT_STATUS_LABELS, CALL_OUTCOME_LABELS, CALL_STATUS_LABELS, TASK_STATUS_LABELS } from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { forClinic } from "@/server/clinic-scope";
import { customerName } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { formatUsPhone } from "@/server/phone";
import { requireUser } from "@/server/session";
import { formatDuration, formatInZone } from "@/server/time";

import { NoClinic } from "../../_components/no-clinic";

export const metadata: Metadata = { title: "Call details" };

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

export default async function CallPage({ params }: { params: Promise<{ callId: string }> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const { callId } = await params;
  const call = await forClinic(clinic.id).call.findUnique({
    where: { id: callId },
    include: {
      customer: { select: { id: true, firstName: true, lastName: true } },
      appointments: {
        select: { id: true, startsAt: true, status: true, service: { select: { name: true } } },
        orderBy: { startsAt: "asc" },
      },
      tasks: { select: { id: true, title: true, status: true }, orderBy: { createdAt: "desc" } },
    },
  });
  // Also covers a call that belongs to a different clinic than the one selected.
  if (!call) notFound();

  const extracted =
    call.extracted && typeof call.extracted === "object" && !Array.isArray(call.extracted)
      ? Object.entries(call.extracted).filter(([, value]) => value !== null && value !== "")
      : [];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link
          href="/dashboard/calls"
          className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1 text-sm"
        >
          <ChevronLeft className="size-4" /> Calls
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold">
            Call from {call.customer ? customerName(call.customer) : formatUsPhone(call.fromNumber)}
          </h1>
          <Badge variant="secondary">{CALL_STATUS_LABELS[call.status]}</Badge>
        </div>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Detail label="Caller">
              {call.customer ? (
                <Link className="hover:underline" href={`/dashboard/customers/${call.customer.id}`}>
                  {customerName(call.customer)}
                </Link>
              ) : (
                "Unknown caller"
              )}
            </Detail>
            <Detail label="Caller number">{formatUsPhone(call.fromNumber)}</Detail>
            <Detail label="Started">{formatInZone(call.startedAt ?? call.createdAt, clinic.timezone)}</Detail>
            <Detail label="Ended">{call.endedAt ? formatInZone(call.endedAt, clinic.timezone) : "Not recorded"}</Detail>
            <Detail label="Length">
              {call.durationSeconds === null ? "Not recorded" : formatDuration(call.durationSeconds)}
            </Detail>
            <Detail label="Outcome">{call.outcome ? CALL_OUTCOME_LABELS[call.outcome] : "None"}</Detail>
            {call.transferredTo && <Detail label="Transferred to">{formatUsPhone(call.transferredTo)}</Detail>}
            {call.handoffReason && <Detail label="Handoff reason">{call.handoffReason}</Detail>}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Summary</CardTitle>
          <CardDescription>Written by the AI. Check the transcript before relying on it.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className={call.summary ? "text-sm" : "text-muted-foreground text-sm"}>
            {call.summary ?? "No summary for this call."}
          </p>
          {extracted.length > 0 && (
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {extracted.map(([key, value]) => (
                <Detail key={key} label={key}>
                  {typeof value === "string" || typeof value === "number" ? value : JSON.stringify(value)}
                </Detail>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Recording and transcript</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {call.recordingUrl ? (
            // biome-ignore lint/a11y/useMediaCaption: the full transcript is shown below as the text alternative
            <audio className="w-full" controls preload="none" src={call.recordingUrl} />
          ) : (
            <p className="text-muted-foreground text-sm">No recording for this call.</p>
          )}
          {call.transcript ? (
            <div className="bg-muted/50 max-h-96 overflow-y-auto rounded-lg border p-4 text-sm whitespace-pre-wrap">
              {call.transcript}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No transcript for this call.</p>
          )}
        </CardContent>
      </Card>

      {(call.appointments.length > 0 || call.tasks.length > 0) && (
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Linked records</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm">
              {call.appointments.map((appointment) => (
                <li key={appointment.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">Appointment:</span>
                  {appointment.service.name}, {formatInZone(appointment.startsAt, clinic.timezone)}
                  <Badge variant="outline">{APPOINTMENT_STATUS_LABELS[appointment.status]}</Badge>
                </li>
              ))}
              {call.tasks.map((task) => (
                <li key={task.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">Task:</span>
                  {task.title}
                  <Badge variant="outline">{TASK_STATUS_LABELS[task.status]}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
