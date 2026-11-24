import Link from "next/link";

import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Prisma } from "@/generated/prisma/client";
import { TASK_SOURCE_LABELS } from "@/lib/labels";
import { ROLE_ADMIN } from "@/lib/roles";
import { forClinic } from "@/server/clinic-scope";
import { timezoneLabel } from "@/server/clinics/schema";
import { customerName } from "@/server/crm/customers";
import { getCurrentClinic } from "@/server/current-clinic";
import { pageArgs, pageNumber, param, type SearchParams } from "@/server/pagination";
import { requireUser } from "@/server/session";
import { listAssignees } from "@/server/team/queries";
import { formatInZone, toLocalInput } from "@/server/time";

import { ListFilter, ListSearch } from "../_components/list/list-controls";
import { ListPager } from "../_components/list/list-pager";
import { NoClinic } from "../_components/no-clinic";
import { TaskDialog } from "./_components/task-dialog";
import { TaskStatusSelect } from "./_components/task-status-select";

export const metadata: Metadata = { title: "Tasks" };

const VIEWS = [
  { value: "", label: "Open" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All tasks" },
];

function viewFilter(view: string, now: Date): Prisma.TaskWhereInput {
  const open = { status: { in: ["PENDING", "IN_PROGRESS"] } } satisfies Prisma.TaskWhereInput;
  if (view === "overdue") return { ...open, dueAt: { lt: now } };
  if (view === "completed") return { status: "COMPLETED" };
  if (view === "all") return {};
  return open;
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const clinic = await getCurrentClinic();
  if (!clinic) return <NoClinic isAdmin={user.role === ROLE_ADMIN} />;

  const params = await searchParams;
  const query = param(params, "q");
  const page = pageNumber(params);
  const now = new Date();
  const where: Prisma.TaskWhereInput = {
    ...viewFilter(param(params, "view"), now),
    ...(query ? { title: { contains: query, mode: "insensitive" } } : {}),
  };
  const db = forClinic(clinic.id);
  const [tasks, total, assignees] = await Promise.all([
    db.task.findMany({
      where,
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        source: true,
        urgent: true,
        dueAt: true,
        assignedToId: true,
        assignedTo: { select: { name: true } },
        customer: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [{ urgent: "desc" }, { dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      ...pageArgs(page),
    }),
    db.task.count({ where }),
    listAssignees(),
  ]);
  const zone = timezoneLabel(clinic.timezone);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-xl leading-none">Tasks</CardTitle>
        <CardDescription>
          Follow-ups for {clinic.name}. Times are in clinic time ({zone}).
        </CardDescription>
        <CardAction>
          <TaskDialog clinicId={clinic.id} timezoneLabel={zone} assignees={assignees} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        <div className="flex flex-wrap items-center gap-3 px-4">
          <ListSearch placeholder="Search tasks" />
          <ListFilter name="view" label="Show" options={VIEWS} />
        </div>
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader className="[&_tr]:border-t">
            <TableRow>
              <TableHead>Task</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Assigned to</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Edit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground h-24 text-center">
                  No tasks to show.
                </TableCell>
              </TableRow>
            ) : (
              tasks.map((task) => {
                const open = task.status === "PENDING" || task.status === "IN_PROGRESS";
                const overdue = open && task.dueAt !== null && task.dueAt < now;
                return (
                  <TableRow key={task.id}>
                    <TableCell className="max-w-80">
                      <div className="flex items-center gap-2 font-medium">
                        <span className="truncate">{task.title}</span>
                        {task.urgent && <Badge variant="destructive">Urgent</Badge>}
                      </div>
                      {task.description && <p className="text-muted-foreground truncate text-sm">{task.description}</p>}
                    </TableCell>
                    <TableCell>
                      {task.customer ? (
                        <Link className="hover:underline" href={`/dashboard/customers/${task.customer.id}`}>
                          {customerName(task.customer)}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell>{TASK_SOURCE_LABELS[task.source]}</TableCell>
                    <TableCell className="tabular-nums">
                      {task.dueAt ? (
                        <span className={overdue ? "text-destructive font-medium" : undefined}>
                          {formatInZone(task.dueAt, clinic.timezone)}
                          {overdue && " (overdue)"}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">No due date</span>
                      )}
                    </TableCell>
                    <TableCell className={task.assignedTo ? undefined : "text-muted-foreground"}>
                      {task.assignedTo?.name ?? "Unassigned"}
                    </TableCell>
                    <TableCell>
                      <TaskStatusSelect clinicId={clinic.id} taskId={task.id} title={task.title} status={task.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <TaskDialog
                        clinicId={clinic.id}
                        timezoneLabel={zone}
                        assignees={assignees}
                        task={{
                          id: task.id,
                          title: task.title,
                          description: task.description,
                          dueAtLocal: task.dueAt ? toLocalInput(task.dueAt, clinic.timezone) : "",
                          assignedToId: task.assignedToId,
                          urgent: task.urgent,
                        }}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        <ListPager pathname="/dashboard/tasks" searchParams={params} page={page} total={total} />
      </CardContent>
    </Card>
  );
}
