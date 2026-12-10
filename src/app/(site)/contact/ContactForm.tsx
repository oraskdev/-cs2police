"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMe } from "@/components/HeaderClient";

const CATEGORIES: [string, string][] = [
  ["general", "General question or correction"],
  ["account", "Account help"],
  ["appeal", "Account appeal (restriction or suspension)"],
  ["payment", "Payment or order question"],
  ["refund", "Refund request"],
  ["privacy", "Privacy request"],
  ["security", "Security report"],
  ["press", "Press"],
  ["partnership", "Partnership enquiry"],
  ["bug", "Bug report"],
  ["feedback", "General feedback about the site"],
];
const HINTS: Record<string, string> = {
  appeal: "Tell us which restriction you are appealing and why you think it is wrong. If your account is suspended you cannot sign in, so add an email address and your SteamID64.",
  refund: "Include your order ID (starts with ORD-), what went wrong and, for a crypto return, the wallet address and network.",
  payment: "Include your order ID (starts with ORD-) and, if you have it, the transaction ID from your wallet.",
  security: "Describe the issue and the steps to reproduce it. Do not include other people’s personal data.",
  bug: "Tell us the page address, what you did, what you expected and what happened instead. Add your browser and device if it looks like a display problem.",
  feedback: "Tell us what works, what does not and what would make the site more useful. To suggest a new feature that others can vote on, use the roadmap’s suggestion form instead.",
  privacy: "Export and deletion are self-service in your dashboard. For anything else, tell us what you need.",
};

type Ticket = { reference: string; subject: string; status: string; category: string; updatedAt: string; messages: { fromStaff: boolean; body: string; createdAt: string }[] };
type Errors = Partial<Record<"subject" | "message" | "email" | "form", string>>;
const fmt = (s: string) => new Date(s).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
const STATUS: Record<string, string> = { OPEN: "Open", PENDING: "In progress", CLOSED: "Closed" };

export function ContactForm() {
  const me = useMe();
  const signedIn = !!me?.user;
  const [category, setCategory] = useState("general");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("category");
    if (c && CATEGORIES.some(([k]) => k === c)) setCategory(c);
  }, []);

  const loadTickets = useCallback(async () => {
    try {
      const r = await fetch("/api/support", { credentials: "same-origin" });
      if (r.ok) setTickets(((await r.json()) as { tickets: Ticket[] }).tickets);
    } catch {}
  }, []);
  useEffect(() => { if (signedIn) void loadTickets(); }, [signedIn, loadTickets]);
  useEffect(() => { if (done) doneRef.current?.focus(); }, [done]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Errors = {};
    const s = subject.trim(), m = message.trim(), em = email.trim();
    if (s.length < 4) errs.subject = "Add a short subject (at least 4 characters).";
    if (m.length < 20) errs.message = "Please describe your request in at least 20 characters.";
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) errs.email = "Enter a valid email address.";
    else if (!em && !signedIn) errs.email = "Add an email address so we can reply, or sign in with Steam first.";
    setErrors(errs);
    const first = (["subject", "message", "email"] as const).find((k) => errs[k]);
    if (first) { (first === "subject" ? subjectRef : first === "message" ? messageRef : emailRef).current?.focus(); return; }

    setBusy(true);
    try {
      const r = await fetch("/api/support", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, subject: s, message: m, ...(em ? { email: em } : {}) }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; reference?: string };
      if (!r.ok || !j.reference) throw new Error(j.error ?? "Your message could not be sent. Please try again.");
      setDone(j.reference); setSubject(""); setMessage("");
      if (signedIn) void loadTickets();
    } catch (e2) {
      setErrors({ form: e2 instanceof Error ? e2.message : "Your message could not be sent. Please try again." });
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-6">
      {done ? (
        <div ref={doneRef} tabIndex={-1} role="status" className="panel border-[#1f6b3d] p-5 outline-none">
          <p className="display text-xl font-bold text-silver">Message received</p>
          <p className="mt-2 text-[#cdd8ea]">Your reference is <strong className="mono text-silver">{done}</strong>. Keep it — quote it if you write to us again about this.</p>
          <p className="mt-2 text-sm text-mute">{signedIn ? "Replies from staff appear under “Your requests” below." : "We will reply to the email address you gave. Email delivery from the service may not be switched on yet; if you have a Steam account, signing in lets you read replies on this page."}</p>
          <button type="button" className="btn btn-ghost mt-4" onClick={() => setDone(null)}>Send another message</button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="panel p-4 sm:p-5" aria-labelledby="cf-h">
          <h2 id="cf-h" className="text-xl font-bold">Send us a message</h2>
          <p className="mt-1 text-sm text-mute">{me === null ? "Checking whether you are signed in…" : signedIn ? `Signed in as ${me.user!.name}. Your request will be linked to your account.` : "You are not signed in. That is fine — add an email address so we can reply."}</p>
          <div className="mt-4 grid gap-4">
            <div>
              <label className="label" htmlFor="cf-cat">What is this about?</label>
              <select id="cf-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value)} aria-describedby={HINTS[category] ? "cf-cat-h" : undefined}>
                {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {HINTS[category] && <p id="cf-cat-h" className="hint">{HINTS[category]}</p>}
            </div>
            <div>
              <label className="label" htmlFor="cf-sub">Subject</label>
              <input ref={subjectRef} id="cf-sub" className="input" maxLength={150} value={subject} required aria-invalid={!!errors.subject} aria-describedby={errors.subject ? "cf-sub-e" : undefined} onChange={(e) => { setSubject(e.target.value); setErrors((x) => ({ ...x, subject: undefined })); }} />
              {errors.subject && <p id="cf-sub-e" role="alert" className="mt-1 text-sm text-danger">{errors.subject}</p>}
            </div>
            <div>
              <label className="label" htmlFor="cf-msg">Message</label>
              <textarea ref={messageRef} id="cf-msg" className="textarea" rows={7} maxLength={5000} value={message} required aria-invalid={!!errors.message} aria-describedby={`cf-msg-h${errors.message ? " cf-msg-e" : ""}`} onChange={(e) => { setMessage(e.target.value); setErrors((x) => ({ ...x, message: undefined })); }} />
              <p id="cf-msg-h" className="hint">{message.length}/5000. Never send your Steam password, Steam Guard codes or wallet seed phrase — we will never ask for them.</p>
              {errors.message && <p id="cf-msg-e" role="alert" className="mt-1 text-sm text-danger">{errors.message}</p>}
            </div>
            <div>
              <label className="label" htmlFor="cf-em">Email address {signedIn ? "(optional)" : "(needed for a reply)"}</label>
              <input ref={emailRef} id="cf-em" type="email" inputMode="email" autoComplete="email" className="input sm:max-w-md" maxLength={200} value={email} aria-invalid={!!errors.email} aria-describedby={`cf-em-h${errors.email ? " cf-em-e" : ""}`} onChange={(e) => { setEmail(e.target.value); setErrors((x) => ({ ...x, email: undefined })); }} />
              <p id="cf-em-h" className="hint">Used only to reply to this request.</p>
              {errors.email && <p id="cf-em-e" role="alert" className="mt-1 text-sm text-danger">{errors.email}</p>}
            </div>
          </div>
          {errors.form && <p role="alert" className="mt-4 text-sm text-danger">{errors.form}</p>}
          <button type="submit" className="btn btn-primary mt-5 w-full sm:w-auto" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
        </form>
      )}

      {signedIn && (
        <section className="panel p-4 sm:p-5" aria-labelledby="tk-h">
          <h2 id="tk-h" className="text-xl font-bold">Your requests</h2>
          {tickets === null ? <p className="mt-2 text-sm text-mute" role="status">Loading your requests…</p> : tickets.length === 0 ? <p className="mt-2 text-sm text-mute">You have not sent any requests while signed in.</p> : (
            <ul className="mt-3 grid gap-3">
              {tickets.map((t) => (
                <li key={t.reference}>
                  <details className="rounded-xl border border-line">
                    <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 p-3">
                      <span className="min-w-0 break-words font-semibold text-silver"><span className="mono text-blue-2">{t.reference}</span> · {t.subject}</span>
                      <span className="flex items-center gap-2 text-xs text-dim">
                        {t.messages.some((m) => m.fromStaff) && <span className="badge badge-ok">Staff replied</span>}
                        <span className="badge">{STATUS[t.status] ?? t.status}</span>
                      </span>
                    </summary>
                    <ol className="grid gap-2 border-t border-line p-3">
                      {t.messages.map((m, i) => (
                        <li key={i} className={`rounded-lg border p-3 ${m.fromStaff ? "border-line-2 bg-[rgba(66,141,255,.08)]" : "border-line"}`}>
                          <p className="text-xs font-semibold uppercase tracking-wider text-dim">{m.fromStaff ? "CS2Police staff" : "You"} · {fmt(m.createdAt)}</p>
                          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#cdd8ea]">{m.body}</p>
                        </li>
                      ))}
                    </ol>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
