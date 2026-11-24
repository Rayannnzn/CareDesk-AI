import Link from "next/link";

import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Prisma } from "@/generated/prisma/client";
import { LeadStatus } from "@/generated/prisma/enums";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, toOptions } from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { forClinic } from "@/server/clinic-scope";
import { customerName, customerSearch } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { pageArgs, pageNumber, param, type SearchParams } from "@/server/pagination";
import { formatUsPhone } from "@/server/phone";
import { requireUser } from "@/server/session";
import { listAssignees } from "@/server/team/queries";
import { formatInZone } from "@/server/time";

import { ListFilter, ListSearch } from "../_components/list/list-controls";
import { ListPager } from "../_components/list/list-pager";
import { NoClinic } from "../_components/no-clinic";
import { AddLeadDialog, EditLeadDialog } from "./_components/lead-dialogs";

export const metadata: Metadata = { title: "Leads" };

const STATUS_OPTIONS = toOptions(LEAD_STATUS_LABELS, "All statuses");

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const params = await searchParams;
  const query = param(params, "q");
  const status = param(params, "status");
  const page = pageNumber(params);
  const where: Prisma.LeadWhereInput = {
    // Anything that is not a real status is ignored rather than passed to the query.
    ...(status in LeadStatus ? { status: status as LeadStatus } : {}),
    ...(query ? { customer: customerSearch(query) } : {}),
  };
  const db = forClinic(clinic.id);
  const [leads, total, assignees] = await Promise.all([
    db.lead.findMany({
      where,
      select: {
        id: true,
        source: true,
        status: true,
        notes: true,
        assignedToId: true,
        lastContactAt: true,
        createdAt: true,
        assignedTo: { select: { name: true } },
        customer: { select: { id: true, firstName: true, lastName: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
      ...pageArgs(page),
    }),
    db.lead.count({ where }),
    listAssignees(),
  ]);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-xl leading-none">Leads</CardTitle>
        <CardDescription>Potential customers for {clinic.name}, from calls or added by hand.</CardDescription>
        <CardAction>
          <AddLeadDialog clinicId={clinic.id} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        <div className="flex flex-wrap items-center gap-3 px-4">
          <ListSearch placeholder="Search by customer name or phone" />
          <ListFilter name="status" label="Status" options={STATUS_OPTIONS} />
        </div>
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader className="[&_tr]:border-t">
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assigned to</TableHead>
              <TableHead>Last contact</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Edit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-muted-foreground h-24 text-center">
                  {query || status ? "No leads match these filters." : "No leads yet."}
                </TableCell>
              </TableRow>
            ) : (
              leads.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell className="font-medium">
                    <Link className="hover:underline" href={`/dashboard/customers/${lead.customer.id}`}>
                      {customerName(lead.customer)}
                    </Link>
                  </TableCell>
                  <TableCell className="tabular-nums">{formatUsPhone(lead.customer.phone)}</TableCell>
                  <TableCell>{LEAD_SOURCE_LABELS[lead.source]}</TableCell>
                  <TableCell>
                    <Badge variant={lead.status === "LOST" ? "outline" : "secondary"}>
                      {LEAD_STATUS_LABELS[lead.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className={lead.assignedTo ? undefined : "text-muted-foreground"}>
                    {lead.assignedTo?.name ?? "Unassigned"}
                  </TableCell>
                  <TableCell className={lead.lastContactAt ? "tabular-nums" : "text-muted-foreground"}>
                    {lead.lastContactAt ? formatInZone(lead.lastContactAt, clinic.timezone, "date") : "None"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatInZone(lead.createdAt, clinic.timezone, "date")}
                  </TableCell>
                  <TableCell className="text-right">
                    <EditLeadDialog
                      clinicId={clinic.id}
                      assignees={assignees}
                      lead={{
                        id: lead.id,
                        customerName: customerName(lead.customer),
                        status: lead.status,
                        assignedToId: lead.assignedToId,
                        notes: lead.notes,
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <ListPager pathname="/dashboard/leads" searchParams={params} page={page} total={total} />
      </CardContent>
    </Card>
  );
}
