/**
 * Branded HTML for transactional email. Callers keep writing plain text; this renders it into the CS2Police
 * layout (table-based, inline styles, works in Gmail/Outlook/Apple Mail, dark and light clients). The plain
 * text is always sent alongside as the fallback part.
 */

const NAVY = "#0B111B";
const PANEL = "#142238";
const LINE = "#24375a";
const BLUE = "#428DFF";
const SILVER = "#E6EDF7";
const DIM = "#9fb0cc";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export type EmailKind = "notification" | "security";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const URL_RE = /https?:\/\/[^\s<>"']+/g;
const isUrlLine = (l: string) => /^https?:\/\/\S+$/.test(l.trim());

function linkify(text: string): string {
  let out = "";
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;:!?)]+$/, "");
    out += esc(text.slice(last, m.index)) + `<a href="${esc(url)}" style="color:${BLUE};text-decoration:underline;word-break:break-all;">${esc(url)}</a>`;
    last = (m.index ?? 0) + url.length;
  }
  return out + esc(text.slice(last));
}

/** A line such as "Confirm it by opening this link within 24 hours:" gives the button its label. */
function buttonLabel(previous: string | undefined, url: string, subject: string): string {
  const hint = `${previous ?? ""} ${subject}`.toLowerCase();
  if (/reset|new password/.test(hint)) return "Reset password";
  if (/confirm|verify/.test(hint)) return "Confirm email address";
  if (/case/.test(hint) && /\/cases\//.test(url)) return "View your case";
  if (/giveaway/.test(hint) || /\/giveaway/.test(url)) return "Open the giveaway";
  if (/\/dashboard/.test(url)) return "Open your dashboard";
  if (/\/admin/.test(url)) return "Open the admin panel";
  return "Open CS2Police";
}

function button(url: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px;"><tr><td align="center" bgcolor="${BLUE}" style="border-radius:10px;background:${BLUE};background-image:linear-gradient(135deg,#5b9dff 0%,${BLUE} 55%,#2f6fe0 100%);box-shadow:0 6px 22px rgba(66,141,255,.45);">
<a href="${esc(url)}" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:16px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:10px;">${esc(label)}&nbsp;&rarr;</a></td></tr></table>
<p style="margin:0 0 18px;font-family:${FONT};font-size:12px;line-height:18px;color:${DIM};">Button not working? Copy this link:<br><a href="${esc(url)}" style="color:${DIM};text-decoration:underline;word-break:break-all;">${esc(url)}</a></p>`;
}

function body(text: string, subject: string): string {
  const blocks = text.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  let usedButton = false;
  const html: string[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    const para: string[] = [];
    const flush = () => {
      if (para.length) html.push(`<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:26px;color:${SILVER};">${para.map(linkify).join("<br>")}</p>`);
      para.length = 0;
    };
    for (const line of lines) {
      if (isUrlLine(line) && !usedButton) {
        const previous = para[para.length - 1];
        flush();
        html.push(button(line.trim(), buttonLabel(previous, line.trim(), subject)));
        usedButton = true;
      } else para.push(line);
    }
    flush();
  }
  return html.join("\n");
}

export function renderEmailHtml(opts: { subject: string; text: string; origin: string; kind: EmailKind; unsubscribe?: { url: string; label: string; preferencesUrl: string } }): string {
  const { subject, text, origin, kind } = opts;
  const o = origin.replace(/\/$/, "");
  const preheader = text.replace(/\s+/g, " ").trim().slice(0, 110);
  const eyebrow = kind === "security" ? "Security notice" : "CS2Police update";
  const unsub = opts.unsubscribe;
  const footer = kind === "security"
    ? "Security message for the administrator account. If you did not ask for it, you can ignore it; nothing changes until the link is used."
    : unsub
      ? `Sent to the address verified on your account. <a href="${esc(unsub.url)}" style="color:${DIM};text-decoration:underline;">Unsubscribe from ${esc(unsub.label)}</a> &middot; <a href="${esc(unsub.preferencesUrl)}" style="color:${DIM};text-decoration:underline;">Notification settings</a>`
      : `Sent to the address verified on your account. <a href="${o}/dashboard" style="color:${DIM};text-decoration:underline;">Manage notifications</a>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${NAVY};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${NAVY};">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${NAVY}" style="background:${NAVY};"><tr><td align="center" style="padding:32px 14px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 6px 20px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><a href="${o}" style="text-decoration:none;"><img src="${o}/brand/icon-192.png" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px;"></a></td>
<td style="vertical-align:middle;padding-left:12px;font-family:${FONT};font-size:20px;font-weight:800;letter-spacing:.5px;"><a href="${o}" style="text-decoration:none;color:${SILVER};">CS2<span style="color:${BLUE};">POLICE</span></a></td>
</tr></table>
</td></tr>
<tr><td style="height:4px;line-height:4px;font-size:0;border-radius:14px 14px 0 0;background:${BLUE};background-image:linear-gradient(90deg,#2f6fe0 0%,${BLUE} 35%,#9cc4ff 50%,${BLUE} 65%,#2f6fe0 100%);">&nbsp;</td></tr>
<tr><td bgcolor="${PANEL}" style="background:${PANEL};background-image:radial-gradient(circle at 92% 0%,rgba(66,141,255,.22) 0%,rgba(66,141,255,0) 46%);border:1px solid ${LINE};border-top:0;border-radius:0 0 14px 14px;padding:34px 32px 26px;">
<p style="margin:0 0 10px;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:2.4px;text-transform:uppercase;color:${BLUE};">&#10022;&nbsp; ${eyebrow}</p>
<h1 style="margin:0 0 22px;font-family:${FONT};font-size:25px;line-height:32px;font-weight:800;color:#ffffff;">${esc(subject)}</h1>
${body(text, subject)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;"><tr><td style="border-top:1px solid ${LINE};padding-top:16px;font-family:${FONT};font-size:13px;line-height:20px;color:${DIM};">CS2Police never asks for your Steam password or Steam Guard codes, by email or anywhere else.</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:22px 12px 0;font-family:${FONT};font-size:12px;line-height:19px;color:${DIM};">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${SILVER};">Play Fair. Fight Cheaters.</p>
<p style="margin:0 0 6px;">${footer}</p>
<p style="margin:0;"><a href="${o}" style="color:${DIM};text-decoration:underline;">cs2police.com</a> &middot; Independent community site, not affiliated with Valve or Steam.</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}
