import Link from "next/link";

import type { Metadata } from "next";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_ADMIN } from "@/lib/roles";
import { forClinic } from "@/server/clinic-scope";
import { customerName, customerSearch } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { pageArgs, pageNumber, param, type SearchParams } from "@/server/pagination";
import { formatUsPhone } from "@/server/phone";
import { requireUser } from "@/server/session";
import { formatInZone } from "@/server/time";

import { ListSearch } from "../_components/list/list-controls";
import { ListPager } from "../_components/list/list-pager";
import { NoClinic } from "../_components/no-clinic";
import { CustomerDialog } from "./_components/customer-dialog";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const params = await searchParams;
  const query = param(params, "q");
  const page = pageNumber(params);
  const where = query ? customerSearch(query) : {};
  const db = forClinic(clinic.id);
  const [customers, total] = await Promise.all([
    db.customer.findMany({
      where,
      select: { id: true, firstName: true, lastName: true, phone: true, email: true, lastInteractionAt: true },
      orderBy: [{ lastInteractionAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      ...pageArgs(page),
    }),
    db.customer.count({ where }),
  ]);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-xl leading-none">Customers</CardTitle>
        <CardDescription>Everyone who has called or been added for {clinic.name}.</CardDescription>
        <CardAction>
          <CustomerDialog clinicId={clinic.id} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        <div className="px-4">
          <ListSearch placeholder="Search by name, phone or email" />
        </div>
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader className="[&_tr]:border-t">
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Last interaction</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground h-24 text-center">
                  {query ? "No customers match your search." : "No customers yet."}
                </TableCell>
              </TableRow>
            ) : (
              customers.map((customer) => (
                <TableRow key={customer.id}>
                  <TableCell className="font-medium">
                    <Link className="hover:underline" href={`/dashboard/customers/${customer.id}`}>
                      {customerName(customer)}
                    </Link>
                  </TableCell>
                  <TableCell className="tabular-nums">{formatUsPhone(customer.phone)}</TableCell>
                  <TableCell className={customer.email ? undefined : "text-muted-foreground"}>
                    {customer.email ?? "None"}
                  </TableCell>
                  <TableCell className={customer.lastInteractionAt ? "tabular-nums" : "text-muted-foreground"}>
                    {customer.lastInteractionAt ? formatInZone(customer.lastInteractionAt, clinic.timezone) : "None"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <ListPager pathname="/dashboard/customers" searchParams={params} page={page} total={total} />
      </CardContent>
    </Card>
  );
}
