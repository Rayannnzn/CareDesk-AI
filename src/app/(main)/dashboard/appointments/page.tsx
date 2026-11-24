import Link from "next/link";

import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Prisma } from "@/generated/prisma/client";
import { APPOINTMENT_STATUS_LABELS } from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { ACTIVE_STATUSES, dayOf } from "@/server/appointments/availability";
import { forClinic } from "@/server/clinic-scope";
import { timezoneLabel } from "@/server/clinics/schema";
import { customerName, customerSearch } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { prisma } from "@/server/db";
import { pageArgs, pageNumber, param, type SearchParams } from "@/server/pagination";
import { requireUser } from "@/server/session";
import { formatInZone } from "@/server/time";

import { ListFilter, ListSearch } from "../_components/list/list-controls";
import { ListPager } from "../_components/list/list-pager";
import { NoClinic } from "../_components/no-clinic";
import { AppointmentActions } from "./_components/appointment-actions";
import { BookDialog } from "./_components/book-dialog";

export const metadata: Metadata = { title: "Appointments" };

const VIEWS = [
  { value: "", label: "Upcoming" },
  { value: "to-close", label: "Waiting to be closed" },
  { value: "past", label: "Completed and no-shows" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All appointments" },
];

/** Whether the booking has reached the clinic's Google Calendar yet. */
function calendarState(connected: boolean, written: boolean): string {
  if (!connected) return "Not connected";
  return written ? "Written" : "Waiting";
}

function viewFilter(view: string, now: Date): Prisma.AppointmentWhereInput {
  const active = { status: { in: [...ACTIVE_STATUSES] } } satisfies Prisma.AppointmentWhereInput;
  if (view === "to-close") return { ...active, startsAt: { lte: now } };
  if (view === "past") return { status: { in: ["COMPLETED", "NO_SHOW"] } };
  if (view === "cancelled") return { status: "CANCELLED" };
  if (view === "all") return {};
  return { ...active, startsAt: { gt: now } };
}

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const params = await searchParams;
  const query = param(params, "q");
  const view = param(params, "view");
  const page = pageNumber(params);
  const now = new Date();
  const where: Prisma.AppointmentWhereInput = {
    ...viewFilter(view, now),
    ...(query ? { customer: customerSearch(query) } : {}),
  };
  const db = forClinic(clinic.id);
  const [appointments, total, services, calendar] = await Promise.all([
    db.appointment.findMany({
      where,
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        status: true,
        serviceId: true,
        calendarEventId: true,
        service: { select: { name: true } },
        customer: { select: { id: true, firstName: true, lastName: true } },
      },
      // Upcoming appointments read soonest first. Everything else reads newest first.
      orderBy: { startsAt: view === "" ? "asc" : "desc" },
      ...pageArgs(page),
    }),
    db.appointment.count({ where }),
    db.service.findMany({
      where: { active: true },
      select: { id: true, name: true, durationMinutes: true },
      orderBy: { name: "asc" },
    }),
    prisma.clinic.findUniqueOrThrow({ where: { id: clinic.id }, select: { calendarId: true } }),
  ]);
  const zone = timezoneLabel(clinic.timezone);
  const today = dayOf(now, clinic.timezone);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-xl leading-none">Appointments</CardTitle>
        <CardDescription>
          Bookings for {clinic.name}. Times are in clinic time ({zone}).
          {services.length === 0 && " Add a service in the clinic's settings before booking."}
        </CardDescription>
        <CardAction>
          <BookDialog clinicId={clinic.id} today={today} timezoneLabel={zone} services={services} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        <div className="flex flex-wrap items-center gap-3 px-4">
          <ListSearch placeholder="Search by customer name or phone" />
          <ListFilter name="view" label="Show" options={VIEWS} />
        </div>
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader className="[&_tr]:border-t">
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Service</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Clinic calendar</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {appointments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">
                  No appointments to show.
                </TableCell>
              </TableRow>
            ) : (
              appointments.map((appointment) => {
                const active = (ACTIVE_STATUSES as readonly string[]).includes(appointment.status);
                const when = `${formatInZone(appointment.startsAt, clinic.timezone)} to ${formatInZone(appointment.endsAt, clinic.timezone, "time")}`;
                return (
                  <TableRow key={appointment.id}>
                    <TableCell className="tabular-nums">{when}</TableCell>
                    <TableCell className="font-medium">
                      <Link className="hover:underline" href={`/dashboard/customers/${appointment.customer.id}`}>
                        {customerName(appointment.customer)}
                      </Link>
                    </TableCell>
                    <TableCell>{appointment.service.name}</TableCell>
                    <TableCell>
                      <Badge variant={active ? "secondary" : "outline"}>
                        {APPOINTMENT_STATUS_LABELS[appointment.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {calendarState(calendar.calendarId !== null, appointment.calendarEventId !== null)}
                    </TableCell>
                    <TableCell>
                      {active && (
                        <AppointmentActions
                          clinicId={clinic.id}
                          today={today}
                          appointment={{
                            id: appointment.id,
                            serviceId: appointment.serviceId,
                            label: `${customerName(appointment.customer)}, ${appointment.service.name}, ${when}`,
                            started: appointment.startsAt <= now,
                          }}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        <ListPager pathname="/dashboard/appointments" searchParams={params} page={page} total={total} />
      </CardContent>
    </Card>
  );
}
