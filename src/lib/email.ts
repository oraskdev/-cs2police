import { env } from "./env";
import { flag } from "./settings";
import { providerFetch } from "./usage";
import { renderEmailHtml } from "./email-template";

export type EmailResult = { status: "SENT" | "SKIPPED" | "FAILED"; detail?: string };

/** Transactional email via Resend. Sends nothing unless the key is set AND the owner enabled the flag. */
export async function sendEmail(to: string, subject: string, text: string, replyTo?: string): Promise<EmailResult> {
  if (!env.resendApiKey) return { status: "SKIPPED", detail: "RESEND_API_KEY not configured" };
  if (!(await flag("flag.email_notifications"))) return { status: "SKIPPED", detail: "email notifications flag is off" };
  try {
    const res = await providerFetch("resend", "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.emailFrom, to: [to], ...(replyTo ? { reply_to: replyTo } : {}), subject, html: renderEmailHtml({ subject, text, origin: env.origin, kind: "notification" }), text: `${text}\n\n—\nCS2Police.com · Sent to the address verified on your account. Manage notifications: ${env.origin}/dashboard` }),
    }, { retries: 1 });
    if (!res.ok) return { status: "FAILED", detail: `resend HTTP ${res.status}` };
    return { status: "SENT" };
  } catch (e) {
    return { status: "FAILED", detail: e instanceof Error ? e.message : "error" };
  }
}

/**
 * Account-security email (password reset). Not marketing and not a notification, so it does not depend on the
 * notifications flag; it still needs RESEND_API_KEY.
 */
export async function sendSecurityEmail(to: string, subject: string, text: string): Promise<EmailResult> {
  if (!env.resendApiKey) return { status: "SKIPPED", detail: "RESEND_API_KEY not configured" };
  try {
    const res = await providerFetch("resend", "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.emailFrom, to: [to], subject, html: renderEmailHtml({ subject, text, origin: env.origin, kind: "security" }), text: `${text}\n\n—\nCS2Police.com · Security message for the administrator account.` }),
    }, { retries: 1 });
    return res.ok ? { status: "SENT" } : { status: "FAILED", detail: `resend HTTP ${res.status}` };
  } catch (e) {
    return { status: "FAILED", detail: e instanceof Error ? e.message : "error" };
  }
}

export type ListUnsubscribe = { unsubscribeUrl: string; oneClickUrl: string; preferencesUrl: string; label: string };

/**
 * Opt-in notification email (briefing, reminders, alerts) with a one-click unsubscribe: an RFC 8058
 * List-Unsubscribe + List-Unsubscribe-Post header pair, plus an unsubscribe link and a preferences link in the body.
 * Same gates as sendEmail: RESEND_API_KEY and the owner's email-notifications flag.
 */
export async function sendNotificationEmail(to: string, subject: string, text: string, unsub: ListUnsubscribe): Promise<EmailResult> {
  if (!env.resendApiKey) return { status: "SKIPPED", detail: "RESEND_API_KEY not configured" };
  if (!(await flag("flag.email_notifications"))) return { status: "SKIPPED", detail: "email notifications flag is off" };
  try {
    const res = await providerFetch("resend", "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(notificationEmailPayload(to, subject, text, unsub)),
    }, { retries: 1 });
    if (!res.ok) return { status: "FAILED", detail: `resend HTTP ${res.status}` };
    return { status: "SENT" };
  } catch (e) {
    return { status: "FAILED", detail: e instanceof Error ? e.message : "error" };
  }
}

/** The Resend request body (exported for tests). Resend passes custom `headers` through to the message. */
export function notificationEmailPayload(to: string, subject: string, text: string, unsub: ListUnsubscribe) {
  return {
    from: env.emailFrom,
    to: [to],
    subject,
    html: renderEmailHtml({ subject, text, origin: env.origin, kind: "notification", unsubscribe: { url: unsub.unsubscribeUrl, label: unsub.label, preferencesUrl: unsub.preferencesUrl } }),
    text: `${text}\n\n—\nCS2Police.com · Sent to the address verified on your account.\nUnsubscribe from ${unsub.label}: ${unsub.unsubscribeUrl}\nAll notification settings: ${unsub.preferencesUrl}`,
    headers: { "List-Unsubscribe": `<${unsub.oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
