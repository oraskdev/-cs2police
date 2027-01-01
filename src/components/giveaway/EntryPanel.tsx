"use client";
import { useLocale, useT } from "@/i18n/client";
import { localizedPath } from "@/i18n/pages";
import Link from "next/link";
import { drawQuery } from "@/lib/giveaway-calendar";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Entry = {
  dailyTickets: number; claimedToday: boolean;
  tickets: number; bonusTickets: number; bonusCheckedAt: string | null; personaChecked: string;
  email: string | null; tradeUrl: string | null; marketingOptIn: boolean; createdAt: string;
  claimBy: string | null; canClaim: boolean;
  disqualified: boolean; won: boolean; winnerRank: number | null;
};
type PastClaim = { id: string; title: string; deadline: string };
type Me = { claims?: PastClaim[]; signedIn: boolean; name?: string; entry: Entry | null; ineligible: string | null };
type Props = { slug: string; open: boolean; endsAt: string; status: "DRAFT" | "LIVE" | "CLOSED" | "DRAWN"; notStarted: boolean; bonusNameTag: string; bonusTickets: number };

type EntryEvent = "signin" | "form_ready" | "submit" | "error" | "confirmed";
function entryEvent(step: EntryEvent) {
  const client = window as Window & { clarity?: (command: "event", name: string) => void };
  try { client.clarity?.("event", `giveaway_${step}`); } catch { /* Analytics must never interrupt entry. */ }
}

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

function SteamButton({ label, slug }: { label: string; slug: string }) {
  const returnTo = localizedPath(useLocale(), "/giveaway") + drawQuery(slug) + "#enter";
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- an API route that redirects to Steam: needs a full navigation
    <a className="btn btn-primary w-full !min-h-12 text-base" href={`/api/auth/steam/login?next=${encodeURIComponent(returnTo)}`} onClick={() => entryEvent("signin")} rel="nofollow">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="12" cy="12" r="10" opacity=".25" /><circle cx="15.5" cy="9" r="3" /><circle cx="8.5" cy="15" r="2.2" /><path d="m10.3 14 3.2-3.4 1.4 1.3-3.3 3.500z" /></svg>
      {label}
    </a>
  );
}

function TradeLinkHelp() {
  const t = useT();
  return (
    <p className="hint">
      {t("gw.tradeSteps", "Find it in Steam: Inventory → Trade Offers → Who can send me trade offers → “Third-party sites”.")}{" "}
      <a className="text-blue-2 underline underline-offset-2" href={TRADE_PRIVACY} target="_blank" rel="noopener noreferrer">{t("gw.tradeHelp", "Open your trade link page on Steam")}</a>. {t("gw.accountLink", "It must be the link of the account you are signed in with.")}
    </p>
  );
}

function LinkPolicy() {
  const t = useT();
  return <p className="text-sm leading-relaxed text-mute">{t("gw.preSign", "Enter with Steam and email. If you skip the trade link and win, send it within 24 hours of our email or lose the prize.")}</p>;
}

function TradeInput({ value, set, id, required = false }: { value: string; set: (v: string) => void; id: string; required?: boolean }) {
  const t = useT();
  return <div className="space-y-2">
    <label className="label" htmlFor={id}>{t("gw.trade", "Steam trade link")}</label>
    <input id={id} dir="ltr" data-clarity-mask="true" className="input mono text-sm" type="url" inputMode="url" autoComplete="off" spellCheck={false} required={required} onInvalid={e => e.currentTarget.closest("details")?.setAttribute("open", "")} maxLength={200} value={value} onChange={e => set(e.target.value)} placeholder="https://steamcommunity.com/tradeoffer/new/?partner=…&token=…" />
    <TradeLinkHelp />
    <p className="text-xs leading-relaxed text-dim">{t("gw.tradeSafety", "A trade link only lets us send you a trade offer. It cannot be used to sign in to your account or take items. We will never ask for your Steam password, Steam Guard codes or an API key, and you never have to send us an item.")}</p>
  </div>;
}

function ContactFields({ email, setEmail, tradeUrl, setTradeUrl, idp }: { email: string; setEmail: (v: string) => void; tradeUrl: string; setTradeUrl: (v: string) => void; idp: string }) {
  const t = useT();
  const [initiallyOpen] = useState(!!tradeUrl);
  return (
    <>
      <div>
        <label className="label" htmlFor={`${idp}-email`}>{t("gw.email", "Email address")}</label>
        <input id={`${idp}-email`} data-clarity-mask="true" className="input" type="email" inputMode="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <p className="hint">{t("gw.emailHelp", "Only used to contact you if you win.")}</p>
      </div>
      <div className="space-y-2">
        <LinkPolicy />
        <details className="rounded-xl border border-line bg-ink-2 px-3 py-2" open={initiallyOpen}>
          <summary className="cursor-pointer py-1 text-sm font-semibold text-blue-2">{t("gw.optionalLink", "Steam trade link (optional)")}</summary>
          <div className="pt-2"><TradeInput id={`${idp}-trade`} value={tradeUrl} set={setTradeUrl} /></div>
        </details>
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
function PrizeClaim({ claim }: { claim: PastClaim }) {
  const [url, setUrl] = useState("");
  const [state, setState] = useState("");
  return <form className="mb-5 space-y-3 rounded-xl border border-line p-4" onSubmit={async event => {
    event.preventDefault();
    setState("Saving…");
    const r = await api("/api/giveaway/entry/claim", "POST", { entryId: claim.id, tradeUrl: url });
    setState(r.ok ? "Link saved" : r.error);
  }}>
    <strong>Congratulations! You won in {claim.title}.</strong>
    {state !== "Link saved" && <>
      <p>Claim by {new Date(claim.deadline).toUTCString()}</p>
      <TradeInput id={"past-" + claim.id} value={url} set={setUrl} required />
      <button className="btn btn-primary" disabled={state === "Saving…"}>Claim previous prize</button>
    </>}
    <p role="status">{state}</p>
  </form>;
}

export function EntryPanel(props: Props) {
  const t = useT();
  const query = drawQuery(props.slug);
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
  const [expired, setExpired] = useState(false);
  const claimBy = me?.entry?.claimBy;
  useEffect(() => {
    if (!claimBy) return;
    const timer = setTimeout(() => setExpired(true), Math.max(0, Date.parse(claimBy) - Date.now()));
    return () => clearTimeout(timer);
  }, [claimBy]);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!me?.entry?.claimedToday || !p.open) return;
    const now = Date.now();
    const timer = setTimeout(() => setAttempt(n => n+1), 86400000 - now % 86400000 + 1000);
    return () => clearTimeout(timer);
  }, [me?.entry?.claimedToday, p.open, attempt]);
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
    void api<Me>("/api/giveaway/entry" + query, "GET").then((r) => {
      if (!on) return;
      if (!r.ok) return setLoadError(true);
      setMe(r.data);
      if (props.open && r.data.signedIn && !r.data.entry && !r.data.ineligible) entryEvent("form_ready");
      if (r.data.entry) { setEmail(r.data.entry.email ?? ""); setTradeUrl(r.data.entry.tradeUrl ?? ""); setMarketing(r.data.entry.marketingOptIn); }
    });
    return () => { on = false; };
  }, [attempt, props.open, query]);

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name); setMsg(null);
    await fn();
    setBusy(null);
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run("enter", async () => {
      entryEvent("submit");
      const r = await api<{ entry: Entry; created: boolean }>("/api/giveaway/entry" + query, "POST", { email, tradeUrl, acceptRules: rules, confirmEligible: eligible, marketingOptIn: marketing });
      if (!r.ok) {
        entryEvent("error");
        return setMsg({ ok: false, text: r.error });
      }
      if (r.data.created) entryEvent("confirmed");
      adopt(r.data.entry);
      setMsg({ ok: true, text: t("gw.success", "You are in. Good luck.") });
    });
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run("save", async () => {
      const r = await api<{ entry: Entry }>("/api/giveaway/entry" + query, "PATCH", { email, tradeUrl, marketingOptIn: marketing });
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      adopt(r.data.entry); setEditing(false);
      setMsg({ ok: true, text: t("gw.updated", "Your details were updated.") });
    });
  };
  const recheck = () => run("recheck", async () => {
    const r = await api<{ entry: Entry }>("/api/giveaway/entry/recheck" + query, "POST");
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    adopt(r.data.entry);
    setMsg({ ok: true, text: r.data.entry.bonusTickets > 0 ? t("gw.foundTag", "Your Steam name qualifies. You have {tickets} tickets.", { tickets: r.data.entry.tickets }) : t("gw.missingTag", "We could not find {tag} in your Steam name. Steam may take a minute to update.", { tag: p.bonusNameTag }) });
  });
  const withdraw = () => run("withdraw", async () => {
    const r = await api("/api/giveaway/entry" + query, "DELETE");
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMe((m) => (m ? { ...m, entry: null } : m));
    setEmail(""); setTradeUrl(""); setRules(false); setEligible(false); setMarketing(false); setConfirmWithdraw(false); setEditing(false);
    setMsg({ ok: true, text: t("gw.removed", "Your entry and contact details were deleted.") });
  });

  const closedText = p.notStarted ? t("gw.early", "Entries have not opened yet.") : p.status === "DRAWN" ? t("gw.drawn", "The winners have been drawn.") : "Entries are closed. Winners will be contacted privately.";
  const note = msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>;

  let content: React.ReactNode;
  if (loadError) {
    content = <p className="text-sm text-mute">{t("gw.statusError", "Your entry status could not be loaded.")} <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setLoadError(false); setAttempt((n) => n + 1); }}>{t("gw.retry", "Try again")}</button></p>;
  } else if (!me) {
    content = <div aria-busy="true" className="space-y-3"><div className="h-11 rounded-lg bg-[rgba(66,141,255,.08)]" /><div className="h-11 rounded-lg bg-[rgba(66,141,255,.08)]" /><p className="sr-only">{t("gw.loading", "Loading your entry status")}</p></div>;
  } else if (me.entry) {
    const en = me.entry;
    content = (
      <div className="space-y-4">
        {en.disqualified ? (
          <p role="alert" className="rounded-xl border border-[#7a2d3a] bg-[rgba(255,107,107,.08)] px-4 py-3 text-sm text-[#ffd4d4]">{t("gw.disqualified", "This entry has been disqualified. Contact support if you think this is a mistake.")} <Link className="underline underline-offset-2" href="/contact">{t("gw.contact", "Contact support")}</Link>.</p>
        ) : en.won ? (
          <div className="space-y-3">
            <p className="rounded-xl border border-[#1f6b3d] bg-[rgba(74,222,128,.07)] px-4 py-3 text-sm text-[#bbf7d0]">{t("gw.winner", "You won! Check your email for delivery details.")} {en.winnerRank && <span>#{en.winnerRank}</span>}</p>
            {en.canClaim && (expired ? <p role="alert" className="text-sm text-mute">{t("gw.expired", "The 24-hour claim window has ended.")} <Link href="/contact" className="underline">{t("gw.contact", "Contact support")}</Link></p> : (
              <form className="space-y-3" onSubmit={e => {
                e.preventDefault();
                void run("claim", async () => {
                  const r = await api<{ entry: Entry }>("/api/giveaway/entry/claim" + query, "POST", { tradeUrl });
                  if (!r.ok) return setMsg({ ok: false, text: r.error });
                  adopt(r.data.entry);
                  setMsg({ ok: true, text: t("gw.updated", "Your details were updated.") });
                });
              }}>
                <p className="text-sm">{t("gw.claim", "Add your link here or reply to our email within 24 hours to keep your prize.")}</p>
                {en.claimBy && <time className="block font-bold text-blue-2" dateTime={en.claimBy}>{new Date(en.claimBy).toISOString().slice(0,19).replace("T", " ")} UTC</time>}
                <TradeInput id="gw-claim" value={tradeUrl} set={setTradeUrl} required />
                <button className="btn btn-primary w-full" disabled={busy !== null}>{t("gw.save", "Save changes")}</button>
              </form>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#cdd8ea]">{t("gw.entered", "Your entry is confirmed.")} {me.name && <strong>{me.name}</strong>}</p>
        )}
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-line-2 bg-[#0c1524] p-3"><dt className="text-xs font-semibold uppercase tracking-wider text-dim">{t("gw.tickets", "Your tickets")}</dt><dd className="mono mt-1 text-3xl font-bold text-silver">{en.tickets}</dd></div>
          <div className="rounded-xl border border-line-2 bg-[#0c1524] p-3"><dt className="text-xs font-semibold uppercase tracking-wider text-dim">{t("gw.nameBonus", "Name bonus")}</dt><dd className="mt-1 text-sm font-semibold">{en.bonusTickets > 0 ? <span className="text-ok">{t("gw.bonusActive", "Active (+{tickets})", { tickets: en.bonusTickets })}</span> : <span className="text-mute">{t("gw.inactive", "Not active")}</span>}</dd></div>
        </dl>
        {en.tradeUrl && !en.disqualified && <p className="text-sm text-ok">{t("gw.savedLink", "Trade link saved. No reply needed if you win.")}</p>}
        {p.open && !en.disqualified && !en.won && <div className="space-y-2 rounded-xl border border-line-2 bg-ink-2 p-4">
          <p className="eyebrow">Daily bonus · {en.dailyTickets} collected</p>
          <button type="button" className="btn btn-primary w-full" disabled={busy !== null || en.claimedToday}
            onClick={() => void run("daily", async () => {
              const r = await api<{ entry: Entry }>("/api/giveaway/entry/daily" + query, "POST");
              if (!r.ok) return setMsg({ok:false, text:r.error});
              setMe(m => m ? {...m, entry:r.data.entry} : m);
              setMsg({ok:true, text:"Today’s extra ticket is in the draw."});
            })}>{en.claimedToday ? "Claimed today ✓" : busy === "daily" ? "Claiming…" : "Claim one more entry"}</button>
          <p className="hint">One extra ticket per UTC day. Resets at 00:00 UTC while entries are open.</p>
        </div>}
        {!en.tradeUrl && !en.won && !en.disqualified && <LinkPolicy />}
        {p.bonusTickets > 0 && !en.disqualified && !en.won && (
          <div className="text-sm text-mute">
            {en.bonusTickets > 0
              ? <p>{t("gw.keepTag", "Keep {tag} in your Steam name until the draw. Names are checked again at the draw.", { tag: p.bonusNameTag })}</p>
              : <p>{t("gw.addTag", "Add {tag} to your Steam profile name to get {tickets} extra tickets. Then check your name again.", { tag: p.bonusNameTag, tickets: p.bonusTickets })} {en.bonusCheckedAt && <span>{en.personaChecked}</span>}</p>}
            {p.open && <button type="button" className="btn btn-ghost btn-sm mt-2" disabled={busy !== null} onClick={() => void recheck()}>{busy === "recheck" ? t("gw.checking", "Checking…") : t("gw.recheck", "Re-check my name")}</button>}
          </div>
        )}
        {note}
        {p.open && !en.disqualified && (editing ? (
          <form className="space-y-3 border-t border-line pt-4" onSubmit={save}>
            <ContactFields email={email} setEmail={setEmail} tradeUrl={tradeUrl} setTradeUrl={setTradeUrl} idp="gw-edit" />
            <Check id="gw-edit-mkt" checked={marketing} onChange={setMarketing}>{t("gw.mktEdit", "Email me occasional CS2Police news and future giveaways. Optional.")}</Check>
            <div className="flex flex-wrap gap-2"><button className="btn btn-primary btn-sm" disabled={busy !== null}>{busy === "save" ? t("gw.saving", "Saving…") : t("gw.save", "Save changes")}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEditing(false); setEmail(en.email ?? ""); setTradeUrl(en.tradeUrl ?? ""); setMarketing(en.marketingOptIn); }}>{t("gw.cancel", "Cancel")}</button></div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEditing(true); setMsg(null); }}>{t("gw.edit", "Update email or trade link")}</button>
          </div>
        ))}
        {!en.disqualified && !en.won && (confirmWithdraw ? (
          <div className="rounded-xl border border-line-2 p-3 text-sm text-[#cdd8ea]">
            <p>{t("gw.withdrawPrompt", "Withdraw your entry and delete your email and trade link?")} {p.open && t("gw.reenter", "You can enter again while entries are open.")}</p>
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="btn btn-danger btn-sm" disabled={busy !== null} onClick={() => void withdraw()}>{busy === "withdraw" ? t("gw.deleting", "Deleting…") : t("gw.withdrawYes", "Yes, withdraw")}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmWithdraw(false)}>{t("gw.keep", "Keep my entry")}</button></div>
          </div>
        ) : (
          <button type="button" className="text-sm text-mute underline underline-offset-4 hover:text-silver" onClick={() => setConfirmWithdraw(true)}>{t("gw.withdraw", "Withdraw my entry")}</button>
        ))}
      </div>
    );
  } else if (!p.open) {
    content = <div className="space-y-3"><p className="text-sm text-[#cdd8ea]">{closedText}</p>{p.status === "DRAWN" && !me.signedIn && <SteamButton slug={p.slug} label={t("gw.checkWinner", "Sign in with Steam to check your prize")} />}{note}</div>;
  } else if (!me.signedIn) {
    content = (
      <div className="space-y-3">
        <LinkPolicy />
        <SteamButton slug={p.slug} label={t("gw.signIn", "Sign in with Steam to enter")} />
        <p className="text-sm text-mute">{t("gw.signinHelp", "Sign-in happens on Steam’s own website. We receive only your public SteamID. We never see or ask for your password or Steam Guard codes.")}</p>
      </div>
    );
  } else if (me.ineligible) {
    content = <p role="alert" className="text-sm text-[#ffd4d4]">{me.ineligible}</p>;
  } else {
    content = (
      <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm text-[#cdd8ea]">{t("gw.enterAs", "Entering as")} <strong className="text-silver">{me.name}</strong>.</p>
        <ContactFields email={email} setEmail={setEmail} tradeUrl={tradeUrl} setTradeUrl={setTradeUrl} idp="gw" />
        <div className="space-y-3">
          <Check id="gw-rules" checked={rules} onChange={setRules} required>{t("gw.rulesAgree", "I have read and accept the")} <Link className="text-blue-2 underline underline-offset-2" href={"/giveaway/rules" + drawQuery(p.slug)} target="_blank">{t("gw.rules", "official rules")}</Link>.</Check>
          <Check id="gw-age" checked={eligible} onChange={setEligible} required>{t("gw.eligible", "I am 18 or older (or the age of majority where I live), and entering this giveaway is lawful where I live.")}</Check>
          <Check id="gw-mkt" checked={marketing} onChange={setMarketing}>{t("gw.marketing", "Email me occasional CS2Police news and future giveaways. Optional, and not needed to enter.")}</Check>
        </div>
        {note}
        <button className="btn btn-primary w-full !min-h-12 text-base" disabled={busy !== null}>{busy === "enter" ? t("gw.entering", "Entering…") : t("gw.enter", "Enter the giveaway")}</button>
      </form>
    );
  }

  return (
    <section id="enter" aria-labelledby="gw-enter-h" className="panel min-w-0 scroll-mt-24 p-5 md:p-6 [overflow-wrap:anywhere] [&_.btn]:!whitespace-normal [&_.btn]:!leading-snug [&_.btn]:text-center [&_.btn]:py-2 [&_.btn_svg]:shrink-0">
      {me?.claims?.map(c => <PrizeClaim key={c.id} claim={c} />)}
      <h2 id="gw-enter-h" className="display text-xl font-bold">{me?.entry ? t("gw.yourEntry", "Your entry") : t("gw.enter", "Enter the giveaway")}</h2>
      <div className="mt-4 min-h-[12rem]">{content}</div>
    </section>
  );
}
