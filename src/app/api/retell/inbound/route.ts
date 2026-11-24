import { inboundResponse } from "@/server/retell/inbound";
import { readVerified } from "@/server/retell/verify";

/** Retell asks this before answering an inbound call, to get the clinic's details. */
export async function POST(request: Request) {
  const verified = await readVerified(request);
  if (!verified.ok) return verified.response;
  return Response.json(await inboundResponse(verified.body));
}
