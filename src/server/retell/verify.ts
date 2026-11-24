import { Retell } from "retell-sdk";

/**
 * Reads a request from Retell and proves it is genuine before anything is parsed or
 * trusted. Retell signs the exact bytes of the body with the account's API key, and the
 * signature carries a timestamp, so an old request cannot be replayed later.
 *
 * Returns the parsed JSON, or the error response to send back.
 */
export async function readVerified(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const apiKey = process.env.RETELL_API_KEY;
  if (!apiKey) {
    // Without the key nothing can be verified, so nothing is accepted.
    return { ok: false, response: Response.json({ error: "Retell is not configured" }, { status: 503 }) };
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-retell-signature");
  if (!signature || !(await Retell.verify(rawBody, apiKey, signature))) {
    return { ok: false, response: Response.json({ error: "Invalid signature" }, { status: 401 }) };
  }

  try {
    return { ok: true, body: JSON.parse(rawBody) };
  } catch {
    return { ok: false, response: Response.json({ error: "Body is not JSON" }, { status: 400 }) };
  }
}
