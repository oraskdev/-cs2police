"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CARD_KINDS, KIND_LABEL, type CardKind } from "@/lib/cards/types";
import { ShareButtons } from "@/components/cards/ShareButtons";
import { RevokeButton } from "@/components/cards/RevokeButton";

type Opt = { ref: string; label: string };
type Sources = { trainingRecords: Opt[]; trainingProgress: boolean; achievements: Opt[]; matches: Opt[]; configs: Opt[]; crosshairs: Opt[]; inventory: boolean };
type Card = { id: string; token: string | null; kind: CardKind; kindLabel: string; title: string; createdAt: string; revokedAt: string | null };

const EMPTY: Record<CardKind, { text: string; href: string; cta: string }> = {
  training_record: { text: "Record a training result first.", href: "/training", cta: "Training Academy" },
  training_progress: { text: "Record a training result first.", href: "/training", cta: "Training Academy" },
  achievement: { text: "Unlock a practice achievement first.", href: "/training", cta: "Training Academy" },
  match: { text: "Add a match to your match review first.", href: "/match-review", cta: "Match review" },
  inventory: { text: "Value your inventory first (signed in, public inventory).", href: "/cs2-inventory-value", cta: "Inventory value" },
  crosshair: { text: "Save a config with current CS2 crosshair commands or a share code to your vault.", href: "/vault", cta: "Config vault" },
  config: { text: "Save a text config to your vault first.", href: "/vault", cta: "Config vault" },
};

export function CardBuilder({ sources, initial }: { sources: Sources; initial: Card[] }) {
  const [kind, setKind] = useState<CardKind>("training_record");
  const [ref, setRef] = useState<string>("");
  const [showName, setShowName] = useState(false);
  const [showSteamId, setShowSteamId] = useState(false);
  const [cards, setCards] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);

  const options: Opt[] | null = useMemo(() => ({
    training_record: sources.trainingRecords, achievement: sources.achievements, match: sources.matches, crosshair: sources.crosshairs, config: sources.configs,
    training_progress: null, inventory: null,
  } as Record<CardKind, Opt[] | null>)[kind], [kind, sources]);
  const available = options ? options.length > 0 : kind === "inventory" ? sources.inventory : sources.trainingProgress;
  const effectiveRef = options ? (options.some((o) => o.ref === ref) ? ref : options[0]?.ref ?? "") : "";
  const qs = new URLSearchParams({ kind, ...(effectiveRef ? { ref: effectiveRef } : {}), ...(showName ? { showName: "1" } : {}), ...(kind === "inventory" && showSteamId ? { showSteamId: "1" } : {}) }).toString();

  async function create() {
    setBusy(true); setErr(null); setCreated(null);
    const r = await fetch("/api/cards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ref: effectiveRef || null, showName, showSteamId: kind === "inventory" && showSteamId }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr((j as { error?: string }).error ?? "Could not create the link."); return; }
    const c = (j as { card: { id: string; token: string; kind: CardKind; title: string; createdAt: string } }).card;
    const row: Card = { ...c, kindLabel: KIND_LABEL[c.kind], revokedAt: null };
    setCreated(row); setCards((x) => [row, ...x]);
  }
  const origin = typeof location !== "undefined" ? location.origin : "";

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className="card grid content-start gap-3 p-4">
        <label className="grid gap-1 text-sm text-mute">Card type
          <select className="select" value={kind} onChange={(e) => { setKind(e.target.value as CardKind); setRef(""); setCreated(null); }}>
            {CARD_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </label>
        {options && options.length > 0 && (
          <label className="grid gap-1 text-sm text-mute">Which one
            <select className="select" value={effectiveRef} onChange={(e) => setRef(e.target.value)}>
              {options.map((o) => <option key={o.ref} value={o.ref}>{o.label}</option>)}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} /> Show my Steam name</label>
        {kind === "inventory" && <label className="flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={showSteamId} onChange={(e) => setShowSteamId(e.target.checked)} /> Show my SteamID</label>}
        {kind === "inventory" && <p className="text-xs text-mute">The value is an estimate from market prices and is labelled as one on the card.</p>}
        {available && <button type="button" className="btn btn-primary" disabled={busy} onClick={create}>Create share link</button>}
        {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
      </div>

      <div className="min-w-0">
        {!available ? (
          <div className="card p-6 text-mute"><p>{EMPTY[kind].text}</p><Link className="btn btn-ghost btn-sm mt-3" href={EMPTY[kind].href}>{EMPTY[kind].cta}</Link></div>
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- owner-only PNG preview, not cacheable */}
            <img key={qs} src={`/api/cards/preview?${qs}`} alt={`Preview of your ${KIND_LABEL[kind].toLowerCase()} card`} width={1200} height={630} className="h-auto w-full rounded-2xl border border-line" />
            <div className="mt-3"><ShareButtons imageUrl={`/api/cards/preview?${qs}&download=1`} title={KIND_LABEL[kind]} filename={`cs2police-${kind.replace(/_/g, "-")}.png`} pageUrl={created?.token ? `${origin}/share/${created.token}` : null} /></div>
            {created?.token && <p className="mt-2 break-all text-sm text-mute">Share link created: <a className="mono text-blue-2 underline" href={`/share/${created.token}`}>{origin}/share/{created.token}</a></p>}
          </>
        )}
      </div>

      <section className="card p-4 lg:col-span-2" aria-labelledby="links-h">
        <h2 id="links-h" className="font-semibold text-silver">Your share links</h2>
        {cards.length === 0 ? <p className="mt-2 text-sm text-mute">No share links yet.</p> : (
          <ul className="mt-2 grid gap-2">
            {cards.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-medium text-silver">{c.title}</span>
                <span className="text-mute">{c.kindLabel} · {c.createdAt.slice(0, 10)}</span>
                {c.revokedAt || !c.token ? <span className="badge">Revoked</span> : (
                  <>
                    <a className="text-blue-2 underline" href={`/share/${c.token}`}>Open</a>
                    <RevokeButton id={c.id} onDone={() => setCards((x) => x.map((y) => (y.id === c.id ? { ...y, token: null, revokedAt: new Date().toISOString() } : y)))} />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
