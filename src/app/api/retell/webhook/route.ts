import { readVerified } from "@/server/retell/verify";
import { handleWebhook } from "@/server/retell/webhook";

/** Retell posts call events here: started, ended, analysed, and transfer results. */
export async function POST(request: Request) {
  const verified = await readVerified(request);
  if (!verified.ok) return verified.response;

  try {
    await handleWebhook(verified.body);
  } catch (error) {
    console.error("[retell] webhook processing failed", error instanceof Error ? error.name : "unknown error");
    // A 500 makes Retell deliver the event again.
    return Response.json({ error: "Processing failed" }, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
