import Link from "next/link";

import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { US_TIMEZONES } from "@/server/clinics/schema";
import { prisma } from "@/server/db";
import { requireAdmin } from "@/server/session";

export const metadata: Metadata = { title: "Clinics" };

const timezoneLabels = new Map<string, string>(US_TIMEZONES.map((zone) => [zone.value, zone.label]));

export default async function ClinicsPage() {
  await requireAdmin();
  const clinics = await prisma.clinic.findMany({
    select: {
      id: true,
      name: true,
      timezone: true,
      active: true,
      retellAgentId: true,
      calendarId: true,
      _count: { select: { services: { where: { active: true } } } },
    },
    orderBy: { name: "asc" },
  });

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-xl leading-none">Clinics</CardTitle>
        <CardDescription>Each clinic has its own settings, services and data.</CardDescription>
        <CardAction>
          <Button size="sm" asChild>
            <Link href="/dashboard/clinics/new">
              <Plus /> New clinic
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-0">
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader>
            <TableRow>
              <TableHead>Clinic</TableHead>
              <TableHead>Timezone</TableHead>
              <TableHead>Services</TableHead>
              <TableHead>Retell agent</TableHead>
              <TableHead>Calendar</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clinics.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">
                  No clinics yet. Create the first one to get started.
                </TableCell>
              </TableRow>
            ) : (
              clinics.map((clinic) => (
                <TableRow key={clinic.id}>
                  <TableCell className="font-medium">
                    <Link className="hover:underline" href={`/dashboard/clinics/${clinic.id}`}>
                      {clinic.name}
                    </Link>
                  </TableCell>
                  <TableCell>{timezoneLabels.get(clinic.timezone) ?? clinic.timezone}</TableCell>
                  <TableCell className="tabular-nums">{clinic._count.services}</TableCell>
                  <TableCell className={clinic.retellAgentId ? undefined : "text-muted-foreground"}>
                    {clinic.retellAgentId ? "Connected" : "Not set"}
                  </TableCell>
                  <TableCell className={clinic.calendarId ? undefined : "text-muted-foreground"}>
                    {clinic.calendarId ? "Connected" : "Not set"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={clinic.active ? "secondary" : "outline"}>
                      {clinic.active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
