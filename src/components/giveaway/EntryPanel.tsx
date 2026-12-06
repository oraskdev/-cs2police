"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ENTRY_CHANGED } from "./EntryCount";

type Entry = {
  tickets: number; bonusTickets: number; bonusCheckedAt: string | null; personaChecked: string;
  email: string | null; tradeUrl: string | null; marketingOptIn: boolean; createdAt: string;
  disqualified: boolean; won: boolean; winnerRank: number | null;
};
type Me = { signedIn: boolean; name?: string; entry: Entry | null; ineligible: string | null };
type Props = { open: boolean; endsAt: string; status: "DRAFT" | "LIVE" | "CLOSED" | "DRAWN"; notStarted: boolean; bonusNameTag: string; bonusTickets: number };

const SIGN_IN = "/api/auth/steam/login?next=%2Fgiveaway";
const TRADE_PRIVACY = "https://steamcommunity.com/my/tradeoffers/privacy";

async function api<T>(url: string, method: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, { method, credentials: "same-origin", headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data: j as T } : { ok: false, error: j.error ?? `Request failed (${res.status}).` };
  } catch {
    return { ok: false, error: "Network error. Check your connection and try again." };
  }
}

function SteamButton({ label }: { label: string }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- an API route that redirects to Steam: needs a full navigation
    <a className="btn btn-primary w-full !min-h-12 text-base" href={SIGN_IN} rel="nofollow">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="12" cy="12" r="10" opacity=".25" /><circle cx="15.5" cy="9" r="3" /><circle cx="8.5" cy="15" r="2.2" /><path d="m10.3 14 3.2-3.4 1.4 1.3-3.3 3.500z" /></svg>
      {label}
    </a>
  );
}

function TradeLinkHelp() {
  return (
    <p className="hint">
      Find it in Steam: Inventory → Trade Offers → Who can send me trade offers → “Third-party sites”.{" "}
      <a className="text-blue-2 underline underline-offset-2" href={TRADE_PRIVACY} target="_blank" rel="noopener noreferrer">Open your trade link page on Steam</a>. It must be the link of the account you are signed in with.
    </p>
  );
}

function ContactFields({ email, setEmail, tradeUrl, setTradeUrl, idp }: { email: string; setEmail: (v: string) => void; tradeUrl: string; setTradeUrl: (v: string) => void; idp: string }) {
  return (
    <>
      <div>
        <label className="label" htmlFor={`${idp}-email`}>Email address</label>
        <input id={`${idp}-email`} data-clarity-mask="true" className="input" type="email" inputMode="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <p className="hint">Only used to contact you if you win.</p>
      </div>
      <div>
        <label className="label" htmlFor={`${idp}-trade`}>Steam trade link</label>
        <input id={`${idp}-trade`} data-clarity-mask="true" className="input mono text-sm" type="url" inputMode="url" autoComplete="off" spellCheck={false} required maxLength={200} value={tradeUrl} onChange={(e) => setTradeUrl(e.target.value)} placeholder="https://steamcommunity.com/tradeoffer/new/?partner=…&token=…" />
        <TradeLinkHelp />
      </div>
    </>
  );
}

function Check({ id, checked, onChange, children, required }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-[#cdd8ea]">
      <input id={id} type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#428DFF]" checked={checked} required={required} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

/** Entry form and the entrant's own status. Loaded client-side so the giveaway page itself stays cacheable. */
export function EntryPanel(props: Props) {
  // The page is cached for a minute: close the form on the visitor's clock the moment the end date passes.
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const end = Date.parse(props.endsAt);
    const check = () => setEnded(Date.now() >= end);
    check();
    const t = setInterval(check, 15_000);
    return () => clearInterval(t);
  }, [props.endsAt]);
  const p = { ...props, open: props.open && !ended };
  const [me, setMe] = useState<Me | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [email, setEmail] = useState("");
  const [tradeUrl, setTradeUrl] = useState("");
  const [rules, setRules] = useState(false);
  const [eligible, setEligible] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  const adopt = useCallback((entry: Entry | null) => {
    setMe((m) => (m ? { ...m, entry } : m));
    if (entry) { setEmail(entry.email ?? ""); setTradeUrl(entry.tradeUrl ?? ""); setMarketing(entry.marketingOptIn); }
  }, []);

  useEffect(() => {
    let on = true;
    void api<Me>("/api/giveaway/entry", "GET").then((r) => {
      if (!on) return;
      if (!r.ok) return setLoadError(true);
      setMe(r.data);
      if (r.data.entry) { setEmail(r.data.entry.email ?? ""); setTradeUrl(r.data.entry.tradeUrl ?? ""); setMarketing(r.data.entry.marketingOptIn); }
    });
    return () => { on = false; };
  }, []);

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name); setMsg(null);
    await fn();
    setBusy(null);
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run("enter", async () => {
      const r = await api<{ entry: Entry; created: boolean }>("/api/giveaway/entry", "POST", { email, tradeUrl, acceptRules: rules, confirmEligible: eligible, marketingOptIn: marketing });
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      if (r.data.created) window.dispatchEvent(new CustomEvent(ENTRY_CHANGED, { detail: 1 }));
      adopt(r.data.entry);
      setMsg({ ok: true, text: "You are in. Good luck." });
    });
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run("save", async () => {
      const r = await api<{ entry: Entry }>("/api/giveaway/entry", "PATCH", { email, tradeUrl, marketingOptIn: marketing });
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      adopt(r.data.entry); setEditing(false);
      setMsg({ ok: true, text: "Your details were updated." });
    });
  };
  const recheck = () => run("recheck", async () => {
    const r = await api<{ entry: Entry }>("/api/giveaway/entry/recheck", "POST");
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    adopt(r.data.entry);
    setMsg({ ok: true, text: r.data.entry.bonusTickets > 0 ? `Name found. You now have ${r.data.entry.tickets} tickets.` : `“${p.bonusNameTag}” was not found in your Steam name “${r.data.entry.personaChecked}”. Steam can take a minute to show a new name.` });
  });
  const withdraw = () => run("withdraw", async () => {
    const r = await api("/api/giveaway/entry", "DELETE");
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMe((m) => (m ? { ...m, entry: null } : m));
    window.dispatchEvent(new CustomEvent(ENTRY_CHANGED, { detail: -1 }));
    setEmail(""); setTradeUrl(""); setRules(false); setEligible(false); setMarketing(false); setConfirmWithdraw(false); setEditing(false);
    setMsg({ ok: true, text: "Your entry and contact details were deleted." });
  });

  const closedText = p.notStarted ? "Entries have not opened yet." : p.status === "DRAWN" ? "The winners have been drawn." : "Entries are closed. Winners will be announced here.";
  const note = msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>;

  let content: React.ReactNode;
  if (loadError) {
    content = <p className="text-sm text-mute">Your entry status could not be loaded. Reload the page to try again.</p>;
  } else if (!me) {
    content = <div aria-busy="true" className="space-y-3"><div className="h-11 rounded-lg bg-[rgba(66,141,255,.08)]" /><div className="h-11 rounded-lg bg-[rgba(66,141,255,.08)]" /><p className="sr-only">Loading your entry status</p></div>;
  } else if (me.entry) {
    const en = me.entry;
    content = (
      <div className="space-y-4">
        {en.disqualified ? (
          <p role="alert" className="rounded-xl border border-[#7a2d3a] bg-[rgba(255,107,107,.08)] px-4 py-3 text-sm text-[#ffd4d4]">This entry has been disqualified and will not take part in the draw. <Link className="underline underline-offset-2" href="/contact">Contact support</Link> if you think this is a mistake.</p>
        ) : en.won ? (
          <p className="rounded-xl border border-[#1f6b3d] bg-[rgba(74,222,128,.07)] px-4 py-3 text-sm text-[#bbf7d0]">You won{en.winnerRank ? ` (winner #${en.winnerRank})` : ""}. We will email you within 7 days of the draw. Reply within 7 days and keep your trade link working.</p>
        ) : (
          <p className="text-sm text-[#cdd8ea]">You are entered{me.name ? <> as <strong className="text-silver">{me.name}</strong></> : null}.</p>
        )}
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-line-2 bg-[#0c1524] p-3"><dt className="text-xs font-semibold uppercase tracking-wider text-dim">Your tickets</dt><dd className="mono mt-1 text-3xl font-bold text-silver">{en.tickets}</dd></div>
          <div className="rounded-xl border border-line-2 bg-[#0c1524] p-3"><dt className="text-xs font-semibold uppercase tracking-wider text-dim">Name bonus</dt><dd className="mt-1 text-sm font-semibold">{en.bonusTickets > 0 ? <span className="text-ok">+{en.bonusTickets} active</span> : <span className="text-mute">Not active</span>}</dd></div>
        </dl>
        {p.bonusTickets > 0 && !en.disqualified && (
          <div className="text-sm text-mute">
            {en.bonusTickets > 0
              ? <p>Keep <strong className="text-silver">{p.bonusNameTag}</strong> in your Steam name until the winners are drawn. Names are checked again at the draw.</p>
              : <p>Add <strong className="text-silver">{p.bonusNameTag}</strong> to your Steam profile name (Steam → Edit Profile → Profile Name) for {p.bonusTickets} extra tickets, then press the button.{en.bonusCheckedAt ? <> Last checked name: “{en.personaChecked}”.</> : <> Steam could not be reached when you entered, so your name has not been checked yet.</>}</p>}
            {p.open && <button type="button" className="btn btn-ghost btn-sm mt-2" disabled={busy !== null} onClick={() => void recheck()}>{busy === "recheck" ? "Checking…" : "Re-check my name"}</button>}
          </div>
        )}
        {note}
        {p.open && !en.disqualified && (editing ? (
          <form className="space-y-3 border-t border-line pt-4" onSubmit={save}>
            <ContactFields email={email} setEmail={setEmail} tradeUrl={tradeUrl} setTradeUrl={setTradeUrl} idp="gw-edit" />
            <Check id="gw-edit-mkt" checked={marketing} onChange={setMarketing}>Email me occasional CS2Police news and future giveaways. Optional.</Check>
            <div className="flex flex-wrap gap-2"><button className="btn btn-primary btn-sm" disabled={busy !== null}>{busy === "save" ? "Saving…" : "Save changes"}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEditing(false); setEmail(en.email ?? ""); setTradeUrl(en.tradeUrl ?? ""); setMarketing(en.marketingOptIn); }}>Cancel</button></div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEditing(true); setMsg(null); }}>Update email or trade link</button>
          </div>
        ))}
        {!en.disqualified && !en.won && (confirmWithdraw ? (
          <div className="rounded-xl border border-line-2 p-3 text-sm text-[#cdd8ea]">
            <p>Withdraw your entry? Your email and trade link are deleted{p.open ? " and you can enter again while entries are open" : ""}.</p>
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="btn btn-danger btn-sm" disabled={busy !== null} onClick={() => void withdraw()}>{busy === "withdraw" ? "Deleting…" : "Yes, withdraw"}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmWithdraw(false)}>Keep my entry</button></div>
          </div>
        ) : (
          <button type="button" className="text-sm text-mute underline underline-offset-4 hover:text-silver" onClick={() => setConfirmWithdraw(true)}>Withdraw my entry</button>
        ))}
      </div>
    );
  } else if (!p.open) {
    content = <><p className="text-sm text-[#cdd8ea]">{closedText}</p>{note}</>;
  } else if (!me.signedIn) {
    content = (
      <div className="space-y-3">
        <SteamButton label="Sign in with Steam to enter" />
        <p className="text-sm text-mute">Sign-in happens on Steam’s own website. We receive only your public SteamID. We never see or ask for your password or Steam Guard codes.</p>
      </div>
    );
  } else if (me.ineligible) {
    content = <p role="alert" className="text-sm text-[#ffd4d4]">{me.ineligible}</p>;
  } else {
    content = (
      <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm text-[#cdd8ea]">Entering as <strong className="text-silver">{me.name}</strong>.</p>
        <ContactFields email={email} setEmail={setEmail} tradeUrl={tradeUrl} setTradeUrl={setTradeUrl} idp="gw" />
        <div className="space-y-3">
          <Check id="gw-rules" checked={rules} onChange={setRules} required>I have read and accept the <Link className="text-blue-2 underline underline-offset-2" href="/giveaway/rules" target="_blank">official rules</Link>.</Check>
          <Check id="gw-age" checked={eligible} onChange={setEligible} required>I am 18 or older (or the age of majority where I live), and entering this giveaway is lawful where I live.</Check>
          <Check id="gw-mkt" checked={marketing} onChange={setMarketing}>Email me occasional CS2Police news and future giveaways. Optional, and not needed to enter.</Check>
        </div>
        {note}
        <button className="btn btn-primary w-full !min-h-12 text-base" disabled={busy !== null || !rules || !eligible}>{busy === "enter" ? "Entering…" : "Enter the giveaway"}</button>
        <p className="text-xs leading-relaxed text-dim">A trade link only lets us send you a trade offer. It cannot be used to sign in to your account or take items. We will never ask for your Steam password, Steam Guard codes or an API key, and you never have to send us an item.</p>
      </form>
    );
  }

  return (
    <section id="enter" aria-labelledby="gw-enter-h" className="panel scroll-mt-24 p-5 md:p-6">
      <h2 id="gw-enter-h" className="display text-xl font-bold">{me?.entry ? "Your entry" : "Enter the giveaway"}</h2>
      <div className="mt-4 min-h-[7rem]">{content}</div>
    </section>
  );
}
