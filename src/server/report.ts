import { forClinic } from "@/server/clinic-scope";
import { customerName } from "@/server/crm/customers";

/**
 * A clinic's open follow-ups, for its report (PRD 4.8). The query runs through the
 * clinic-scoped client, so a report can never contain another clinic's records.
 */
export async function getOpenFollowUps(clinicId: string) {
  const tasks = await forClinic(clinicId).task.findMany({
    where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
    select: {
      id: true,
      title: true,
      source: true,
      urgent: true,
      dueAt: true,
      customer: { select: { firstName: true, lastName: true, phone: true } },
    },
    orderBy: [{ urgent: "desc" }, { dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    // A report is a summary. The Tasks screen has the full list.
    take: 200,
  });
  return tasks.map((task) => ({
    ...task,
    customerName: task.customer ? customerName(task.customer) : null,
    customerPhone: task.customer?.phone ?? null,
  }));
}
