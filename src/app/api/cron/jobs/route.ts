import { pullAllCalendars } from "@/server/appointments/calendar-pull";
import { runJobs } from "@/server/jobs/handlers";

import { timingSafeEqual } from "node:crypto";

/**
 * Runs due background jobs (calendar updates, confirmation texts, retries). Meant to be
 * called every minute by the host's scheduler with `Authorization: Bearer <CRON_SECRET>`.
 * Jobs also run right after the request that created them, so this mainly drives retries.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const given = Buffer.from(request.headers.get("authorization") ?? "");
    const expected = Buffer.from(`Bearer ${secret}`);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    // Never run open to the internet. In production the secret is required.
    return Response.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  }

  // Pick up what clinic staff changed in their calendars first, then run what that queued.
  const calendars = await pullAllCalendars();
  const jobs = await runJobs();
  return Response.json({ calendars, jobs });
}
