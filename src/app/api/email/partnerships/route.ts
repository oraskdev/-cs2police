import { verifyEmailEvent, importPartnershipEmail } from "@/lib/partnership-mail";
import { env } from "@/lib/env";
import { fail, json, route } from "@/lib/http";

export const POST = route(async (req) => {
  const secret = process.env.RESEND_PARTNERSHIP_WEBHOOK_SECRET;
  if (!secret) return fail(503, "Email receiving is not configured.");
  if (!req.headers.has("svix-signature")) return fail(401, "Signature required.");
  const reader = req.body?.getReader();
  if (!reader) return fail(400, "Missing event.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 256 * 1024) { await reader.cancel(); return fail(413, "Event too large."); }
    chunks.push(value);
  }
  let event: unknown;
  try { event = verifyEmailEvent(Buffer.concat(chunks).toString("utf8"), req.headers, secret); }
  catch { return fail(401, "Invalid event signature."); }
  const reference = await importPartnershipEmail(event, process.env.RESEND_RECEIVING_API_KEY || env.resendApiKey);
  return json({ ok: true, reference });
}, { csrf: false });
