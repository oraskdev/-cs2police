import { env } from "./env";
import { flag } from "./settings";
import { providerFetch } from "./usage";

export type EmailResult = { status: "SENT" | "SKIPPED" | "FAILED"; detail?: string };

/** Transactional email via Resend. Sends nothing unless the key is set AND the owner enabled the flag. */
export async function sendEmail(to: string, subject: string, text: string): Promise<EmailResult> {
  if (!env.resendApiKey) return { status: "SKIPPED", detail: "RESEND_API_KEY not configured" };
  if (!(await flag("flag.email_notifications"))) return { status: "SKIPPED", detail: "email notifications flag is off" };
  try {
    const res = await providerFetch("resend", "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.emailFrom, to: [to], subject, text: `${text}\n\n—\nCS2Police.com · Sent to the address verified on your account. Manage notifications: ${env.origin}/dashboard` }),
    }, { retries: 1 });
    if (!res.ok) return { status: "FAILED", detail: `resend HTTP ${res.status}` };
    return { status: "SENT" };
  } catch (e) {
    return { status: "FAILED", detail: e instanceof Error ? e.message : "error" };
  }
}
