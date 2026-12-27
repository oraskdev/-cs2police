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

/** One staff-initiated, transactional winner notice. Retries reuse the same provider key. */
export async function sendWinnerNotice(to: string, entryId: string, wonAt: Date, hasLink: boolean): Promise<boolean> {
  if (!env.resendApiKey || !(await flag("flag.email_notifications"))) return false;
  const text = [
    "Congratulations! You won a CS2Police giveaway prize!",
    hasLink ? "Your Steam trade link is already saved. No reply is needed. Keep your link working for delivery."
      : "Within 24 hours of this email, sign in at https://cs2police.com/giveaway#enter to add your Steam trade link or reply with the link for the winning Steam account. If we do not receive a valid link in time, you lose the prize and we draw another winner.",
    "Never send a password, Steam Guard code, payment or item. We will never ask for any of these.",
    "Official rules https://cs2police.com/giveaway/rules",
  ].join("\n\n");
  try {
    const res = await providerFetch("resend", "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json",
        "Idempotency-Key": `giveaway-${entryId}-${wonAt.getTime()}` },
      body: JSON.stringify({ from: env.emailFrom, to: [to], reply_to: "contact@cs2police.com",
        subject: hasLink ? "You won a CS2Police giveaway prize" : "You won a CS2Police prize – claim within 24 hours", text }),
    }, { retries: 1 });
    return res.ok && !!(await res.json() as { id?: string }).id;
  } catch { return false; }
}

/**
 * One partnership outreach message, started by an administrator from /admin/outreach. Plain business email: no
 * account footer, replies go to the address the administrator chose. Needs RESEND_API_KEY only (it is not an account
 * notification, so the notifications flag does not apply). The opt-out line is part of the draft itself.
 */
/** Partnership mail is sent from, and by default answered at, the partnerships mailbox, never a personal address. */
export const OUTREACH_ADDRESS = "partners@cs2police.com";
const OUTREACH_FROM = `CS2Police Partnerships <${OUTREACH_ADDRESS}>`;

export async function sendOutreachEmail(to: string, subject: string, text: string, replyTo: string): Promise<EmailResult> {
  if (!env.resendApiKey) return { status: "SKIPPED", detail: "RESEND_API_KEY not configured" };
  try {
    const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#111">${esc(text).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>")}</div>`;
    const res = await providerFetch("resend", "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: OUTREACH_FROM, to: [to], reply_to: replyTo, subject, text, html }),
    }, { retries: 1 });
    if (!res.ok) return { status: "FAILED", detail: `resend HTTP ${res.status}` };
    return { status: "SENT" };
  } catch (e) {
    return { status: "FAILED", detail: e instanceof Error ? e.message : "error" };
  }
}
