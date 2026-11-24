import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_LABELS, ROLE_OPERATOR } from "@/lib/roles";
import { prisma } from "@/server/db";
import { requireAdmin } from "@/server/session";

import { AddMemberDialog } from "./_components/add-member-dialog";
import { MemberActions } from "./_components/member-actions";

export const metadata: Metadata = { title: "Team" };

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export default async function TeamPage() {
  const admin = await requireAdmin();
  const members = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, banned: true, createdAt: true },
    orderBy: { name: "asc" },
  });

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-xl leading-none">Team</CardTitle>
        <CardDescription>
          Accounts for your internal team. Clinics do not log in, and there is no public sign-up.
        </CardDescription>
        <CardAction>
          <AddMemberDialog />
        </CardAction>
      </CardHeader>
      <CardContent className="px-0">
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Added</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => {
              const role = member.role ?? ROLE_OPERATOR;
              const active = !member.banned;
              return (
                <TableRow key={member.id}>
                  <TableCell className="font-medium">
                    {member.name}
                    {member.id === admin.id && <span className="text-muted-foreground font-normal"> (you)</span>}
                  </TableCell>
                  <TableCell>{member.email}</TableCell>
                  <TableCell>{ROLE_LABELS[role] ?? role}</TableCell>
                  <TableCell>
                    <Badge variant={active ? "secondary" : "outline"}>{active ? "Active" : "Deactivated"}</Badge>
                  </TableCell>
                  <TableCell className="tabular-nums">{dateFormat.format(member.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <MemberActions
                      member={{ id: member.id, name: member.name, role, active }}
                      isSelf={member.id === admin.id}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
