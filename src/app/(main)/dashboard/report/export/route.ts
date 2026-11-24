import { TASK_SOURCE_LABELS } from "@/lib/labels";
import { timezoneLabel } from "@/server/clinics/schema";
import { toCsv } from "@/server/csv";
import { prisma } from "@/server/db";
import { getClinicMetrics, metricRows, reportPeriod } from "@/server/metrics";
import { formatUsPhone } from "@/server/phone";
import { getOpenFollowUps } from "@/server/report";
import { getSession } from "@/server/session";
import { formatInZone } from "@/server/time";

/** Downloads one clinic's report as a CSV file. The internal team sends it to the clinic themselves. */
export async function GET(request: Request) {
  if (!(await getSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const clinicId = url.searchParams.get("clinic") ?? "";
  const clinic = clinicId
    ? await prisma.clinic.findUnique({ where: { id: clinicId }, select: { id: true, name: true, timezone: true } })
    : null;
  if (!clinic) return Response.json({ error: "Clinic not found" }, { status: 404 });

  const period = reportPeriod(Object.fromEntries(url.searchParams), clinic.timezone);
  const now = new Date();
  const [metrics, followUps] = await Promise.all([
    getClinicMetrics(clinic.id, period.range, now),
    getOpenFollowUps(clinic.id),
  ]);

  const csv = toCsv([
    ["Clinic", clinic.name],
    ["Period", period.from, period.to],
    ["Prepared", `${formatInZone(now, clinic.timezone)} (${timezoneLabel(clinic.timezone)} time)`],
    [],
    ["Section", "Metric", "Value"],
    ...metricRows(metrics).map((row) => [row.group, row.label, row.value]),
    [],
    ["Open follow-ups"],
    ["Follow-up", "Customer", "Phone", "Reason", "Due", "Urgent"],
    ...followUps.map((task) => [
      task.title,
      task.customerName,
      task.customerPhone ? formatUsPhone(task.customerPhone) : "",
      TASK_SOURCE_LABELS[task.source],
      task.dueAt ? formatInZone(task.dueAt, clinic.timezone) : "",
      task.urgent ? "Yes" : "No",
    ]),
  ]);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="report-${period.from}-to-${period.to}.csv"`,
      // The file holds customer names and numbers: it must not be kept by any cache.
      "Cache-Control": "no-store",
    },
  });
}
