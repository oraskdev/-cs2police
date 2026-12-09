"use client";
import { useCallback, useEffect, useState } from "react";
import { SteamSignIn, useMe } from "@/components/HeaderClient";
import { BODY_MAX, BODY_MIN, STATUS_LABEL, TITLE_MAX, TITLE_MIN, type FeedbackStatus } from "@/lib/feedback-shared";

type Mine = { id: string; title: string; status: FeedbackStatus; voteCount: number; createdAt: string };
const fmt = (s: string) => new Date(s).toLocaleDateString("en-GB", { dateStyle: "medium" });

/** Signed-in users only. Suggestions are reviewed by a moderator before anyone else can see them. */
export function SuggestionForm({ tools }: { tools: { slug: string; name: string }[] }) {
  const me = useMe();
  const signedIn = !!me?.user;
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tool, setTool] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [mine, setMine] = useState<Mine[] | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/feedback/suggestions", { credentials: "same-origin" });
      if (r.ok) setMine(((await r.json()) as { suggestions: Mine[] }).suggestions);
    } catch {}
  }, []);
  useEffect(() => { if (signedIn) void load(); }, [signedIn, load]);

  if (!me) return <div className="panel p-5 text-sm text-mute">Loading…</div>;
  if (!signedIn) {
    return (
      <div className="panel p-5">
        <h2 className="display text-lg font-semibold">Suggest a feature</h2>
        <p className="mt-2 text-sm text-mute">Sign in with Steam to suggest a feature and vote on the roadmap. We only use your Steam sign-in to limit spam; your name is never shown next to a suggestion.</p>
        <div className="mt-3"><SteamSignIn className="btn btn-primary" /></div>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim(), b = body.trim();
    if (t.length < TITLE_MIN) return setErr(`Add a title of at least ${TITLE_MIN} characters.`);
    if (b.length < BODY_MIN) return setErr(`Describe the feature in at least ${BODY_MIN} characters.`);
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/feedback/suggestions", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: t, body: b, ...(tool ? { toolSlug: tool } : {}) }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Your suggestion could not be sent.");
      setDone(true); setTitle(""); setBody(""); setTool("");
      void load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Your suggestion could not be sent.");
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-6">
      <form className="panel grid gap-4 p-5" onSubmit={submit} noValidate>
        <h2 className="display text-lg font-semibold">Suggest a feature</h2>
        <div>
          <label className="label" htmlFor="fb-title">Title</label>
          <input id="fb-title" className="input" value={title} maxLength={TITLE_MAX} onChange={(e) => { setTitle(e.target.value); setDone(false); }} placeholder="For example: Save crosshair presets to my account" />
        </div>
        <div>
          <label className="label" htmlFor="fb-body">What should it do, and why would it help?</label>
          <textarea id="fb-body" className="textarea min-h-[140px]" value={body} maxLength={BODY_MAX} onChange={(e) => { setBody(e.target.value); setDone(false); }} />
          <p className="mt-1 text-xs text-dim">{body.trim().length}/{BODY_MAX} characters. Plain text only. Do not include personal data.</p>
        </div>
        <div>
          <label className="label" htmlFor="fb-tool">Related tool (optional)</label>
          <select id="fb-tool" className="select" value={tool} onChange={(e) => setTool(e.target.value)}>
            <option value="">Not about a specific tool</option>
            {tools.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
          </select>
        </div>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        {done && <p role="status" className="text-sm text-ok">Thanks. Your suggestion was sent for review. It appears on the public roadmap only if a moderator approves it.</p>}
        <div><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Send suggestion"}</button></div>
      </form>

      {mine && mine.length > 0 && (
        <section className="panel p-5" aria-labelledby="mine-h">
          <h2 id="mine-h" className="display text-lg font-semibold">Your suggestions</h2>
          <p className="mt-1 text-sm text-mute">Only you can see suggestions that are waiting for review or were not accepted.</p>
          <ul className="mt-3 grid gap-2">
            {mine.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm">
                <span className="min-w-0 break-words text-silver">{m.title}</span>
                <span className="flex items-center gap-2 text-xs text-mute"><span className="badge">{STATUS_LABEL[m.status]}</span>{m.status !== "pending" && m.status !== "declined" && <span>{m.voteCount} vote{m.voteCount === 1 ? "" : "s"}</span>}<span>{fmt(m.createdAt)}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
