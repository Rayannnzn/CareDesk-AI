import { after } from "next/server";

import { runJobs } from "@/server/jobs/handlers";
import { runTool } from "@/server/retell/tools";
import { readVerified } from "@/server/retell/verify";

/** Retell calls this when the AI uses one of its custom functions during a call. */
export async function POST(request: Request) {
  const verified = await readVerified(request);
  if (!verified.ok) return verified.response;

  const result = await runTool(verified.body);
  // Send the calendar update and confirmation text once the AI has its answer.
  after(async () => {
    await runJobs();
  });
  return Response.json(result);
}
