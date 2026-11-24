import Link from "next/link";

import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Prisma } from "@/generated/prisma/client";
import { CallStatus } from "@/generated/prisma/enums";
import { CALL_OUTCOME_LABELS, CALL_STATUS_LABELS, toOptions } from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { forClinic } from "@/server/clinic-scope";
import { timezoneLabel } from "@/server/clinics/schema";
import { customerName, customerSearch } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { pageArgs, pageNumber, param, type SearchParams } from "@/server/pagination";
import { formatUsPhone } from "@/server/phone";
import { requireUser } from "@/server/session";
import { dayRangeUtc, formatDuration, formatInZone } from "@/server/time";

import { ListDateFilter, ListFilter, ListSearch } from "../_components/list/list-controls";
import { ListPager } from "../_components/list/list-pager";
import { NoClinic } from "../_components/no-clinic";

export const metadata: Metadata = { title: "Calls" };

const STATUS_OPTIONS = toOptions(CALL_STATUS_LABELS, "All statuses");

/** Calls the caller gave up on, or that broke: the PRD's "missed" calls. */
const MISSED: ReadonlySet<CallStatus> = new Set(["ABANDONED", "FAILED"]);

export default async function CallsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const params = await searchParams;
  const query = param(params, "q");
  const status = param(params, "status");
  const page = pageNumber(params);
  const range = dayRangeUtc(param(params, "from"), param(params, "to"), clinic.timezone);
  const digits = query.replace(/\D/g, "");
  const where: Prisma.CallWhereInput = {
    ...(status in CallStatus ? { status: status as CallStatus } : {}),
    ...(range.gte || range.lt ? { createdAt: range } : {}),
    ...(query
      ? {
          OR: [
            { customer: customerSearch(query) },
            ...(digits.length >= 3 ? [{ fromNumber: { contains: digits } }] : []),
          ],
        }
      : {}),
  };
  const db = forClinic(clinic.id);
  const [calls, total] = await Promise.all([
    db.call.findMany({
      where,
      // The transcript is left out on purpose: it is only loaded on the call's own page.
      select: {
        id: true,
        fromNumber: true,
        startedAt: true,
        createdAt: true,
        durationSeconds: true,
        status: true,
        outcome: true,
        customer: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: "desc" },
      ...pageArgs(page),
    }),
    db.call.count({ where }),
  ]);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-xl leading-none">Calls</CardTitle>
        <CardDescription>
          Calls handled by the AI receptionist for {clinic.name}. Times are in clinic time (
          {timezoneLabel(clinic.timezone)}).
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        <div className="flex flex-wrap items-center gap-3 px-4">
          <ListSearch placeholder="Search by phone or customer" />
          <ListFilter name="status" label="Status" options={STATUS_OPTIONS} />
          <ListDateFilter name="from" label="From" />
          <ListDateFilter name="to" label="To" />
        </div>
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader className="[&_tr]:border-t">
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Caller</TableHead>
              <TableHead>Length</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Outcome</TableHead>
              <TableHead className="text-right">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {calls.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">
                  No calls match these filters.
                </TableCell>
              </TableRow>
            ) : (
              calls.map((call) => (
                <TableRow key={call.id}>
                  <TableCell className="tabular-nums">
                    {formatInZone(call.startedAt ?? call.createdAt, clinic.timezone)}
                  </TableCell>
                  <TableCell>
                    {call.customer ? (
                      <Link className="font-medium hover:underline" href={`/dashboard/customers/${call.customer.id}`}>
                        {customerName(call.customer)}
                      </Link>
                    ) : (
                      <span className="font-medium">Unknown caller</span>
                    )}
                    <div className="text-muted-foreground text-sm tabular-nums">{formatUsPhone(call.fromNumber)}</div>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {call.durationSeconds === null ? "" : formatDuration(call.durationSeconds)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={MISSED.has(call.status) ? "destructive" : "secondary"}>
                      {CALL_STATUS_LABELS[call.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className={call.outcome ? undefined : "text-muted-foreground"}>
                    {call.outcome ? CALL_OUTCOME_LABELS[call.outcome] : "None"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link className="text-sm font-medium hover:underline" href={`/dashboard/calls/${call.id}`}>
                      View
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <ListPager pathname="/dashboard/calls" searchParams={params} page={page} total={total} />
      </CardContent>
    </Card>
  );
}
