import { Download } from "lucide-react";
import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TASK_SOURCE_LABELS } from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { timezoneLabel } from "@/server/clinics/schema";
import { getCurrentClinic } from "@/server/current-clinic";
import { getClinicMetrics, metricRows, reportPeriod } from "@/server/metrics";
import type { SearchParams } from "@/server/pagination";
import { formatUsPhone } from "@/server/phone";
import { getOpenFollowUps } from "@/server/report";
import { requireUser } from "@/server/session";
import { formatInZone } from "@/server/time";

import { ListDateFilter } from "../_components/list/list-controls";
import { NoClinic } from "../_components/no-clinic";
import { PrintButton } from "./_components/print-button";

export const metadata: Metadata = { title: "Clinic report" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const period = reportPeriod(await searchParams, clinic.timezone);
  const now = new Date();
  const [metrics, followUps] = await Promise.all([
    getClinicMetrics(clinic.id, period.range, now),
    getOpenFollowUps(clinic.id),
  ]);
  const rows = metricRows(metrics);
  const groups = [...new Set(rows.map((row) => row.group))];
  const zone = timezoneLabel(clinic.timezone);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {/* Controls are for the team and are left out of the printed report. */}
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <ListDateFilter name="from" label="From" fallback={period.from} />
          <ListDateFilter name="to" label="To" fallback={period.to} />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            {/* The clinic is named in the link, so the download is for the clinic shown here. */}
            <a href={`/dashboard/report/export?clinic=${clinic.id}&from=${period.from}&to=${period.to}`}>
              <Download /> Download CSV
            </a>
          </Button>
          <PrintButton />
        </div>
      </div>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{clinic.name}</h1>
        <p className="text-muted-foreground text-sm">
          Report for {period.from} to {period.to}. Prepared {formatInZone(now, clinic.timezone)} ({zone} time).
        </p>
      </header>

      {groups.map((group) => (
        <section key={group} className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">{group}</h2>
          <Table>
            <TableBody>
              {rows
                .filter((row) => row.group === group)
                .map((row) => (
                  <TableRow key={row.label}>
                    <TableCell>{row.label}</TableCell>
                    <TableCell className="w-32 text-right font-medium tabular-nums">{row.value}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </section>
      ))}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Open follow-ups</h2>
        {followUps.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing is waiting on a follow-up.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Follow-up</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Due</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {followUps.map((task) => (
                <TableRow key={task.id}>
                  <TableCell className="font-medium">
                    {task.title} {task.urgent && <Badge variant="destructive">Urgent</Badge>}
                  </TableCell>
                  <TableCell>{task.customerName ?? ""}</TableCell>
                  <TableCell className="tabular-nums">
                    {task.customerPhone ? formatUsPhone(task.customerPhone) : ""}
                  </TableCell>
                  <TableCell>{TASK_SOURCE_LABELS[task.source]}</TableCell>
                  <TableCell className="tabular-nums">
                    {task.dueAt ? formatInZone(task.dueAt, clinic.timezone) : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
