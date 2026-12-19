"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import type { ProfileResult } from "@/lib/steam/api";
import type { LeetifyProfile, LeetifyResult } from "@/lib/leetify";
import { hasMapPage, mapLabel, mapRankSpread, mapSlug, premierTier, rankFamily, rankName, recentForm, sortMapRanks } from "@/lib/steam/ranks";
import { track } from "@/components/client-ui";
import { LookupPending } from "@/components/LookupPending";
import { doLookup } from "./SteamLookup";
import { LeetifyAttribution } from "./PlayerInsights";

type Mode = "maps" | "premier" | "wingman" | "winrate" | "aim" | "compare";
type Looked = { steamId: string; profile: ProfileResult };

const COPY: Record<Mode, { cta: string; tool: string }> = {
  maps: { cta: "Check map ranks", tool: "cs2-map-rank-checker" },
  premier: { cta: "Check Premier rating", tool: "cs2-premier-rating-checker" },
  wingman: { cta: "Check Wingman rank", tool: "cs2-wingman-rank-checker" },
  winrate: { cta: "Check win rate", tool: "cs2-win-rate-checker" },
  aim: { cta: "Check aim stats", tool: "cs2-aim-stats-checker" },
  compare: { cta: "Compare ranks", tool: "cs2-player-rank-compare" },
};

const nf = new Intl.NumberFormat("en-US");
const int = (n: number) => nf.format(Math.round(n));
const utcDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const NONE = <span className="text-mute">Not reported</span>;
const FAMILY: Record<ReturnType<typeof rankFamily>, string> = { silver: "#b0c3d9", nova: "#f5c542", guardian: "#5e98d9", eagle: "#8cc6ff", supreme: "#d32ee6", global: "#eb4b4b", unknown: "#7f8ea3" };

function Tile({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-line p-3">
      <dt className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</dt>
      <dd className="mono mt-1 break-words text-lg font-bold text-silver">{children}</dd>
      {note && <dd className="mt-0.5 text-xs text-mute">{note}</dd>}
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  const c = FAMILY[rankFamily(rank)];
  return (
    <span className="inline-flex min-w-0 items-start gap-2">
      <span aria-hidden="true" className="mt-1 inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: c }} />
      <span className="font-semibold text-silver">{rankName(rank)}</span>
    </span>
  );
}

/** Why there is nothing to show. Never a guess, never a placeholder rank. */
function NoData({ state, name }: { state: Exclude<LeetifyResult["state"], "ok">; name: string }) {
  const text = {
    none: `Leetify has no profile for ${name}, so there is no rank data to show. Valve does not publish ranks, so we cannot read them from Steam.`,
    private: `${name} has a Leetify profile, but it is not public. Its owner can make it public in Leetify’s privacy settings.`,
    unavailable: "Leetify did not answer just now. Nothing was guessed. Please try again in a few minutes.",
    disabled: "Rank lookups are switched off at the moment.",
  }[state];
  return <p className="rounded-xl border border-line p-4 text-sm text-silver" role="status">{text}</p>;
}

function Who({ r }: { r: Looked }) {
  const s = r.profile.summary;
  return (
    <div className="flex min-w-0 items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {s?.avatar && <img src={s.avatar} alt="" width={40} height={40} className="hidden h-10 w-10 shrink-0 rounded-lg sm:block" loading="lazy" />}
      <div className="min-w-0">
        <div className="break-words font-bold text-white">{s?.personaName ?? r.steamId}</div>
        <div className="mono truncate text-xs text-dim">{r.steamId}</div>
      </div>
    </div>
  );
}

function MapRanks({ l }: { l: LeetifyProfile }) {
  const ranks = sortMapRanks(l.ranks.competitive);
  const spread = mapRankSpread(ranks);
  if (!ranks.length) return <p className="text-sm text-silver">Leetify reports no Competitive map ranks for this player. A map rank appears only after enough Competitive wins on that map.</p>;
  const names = (rows: { map: string }[]) => rows.map((x) => mapLabel(x.map)).join(", ");
  return (
    <>
      {spread && (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Tile label="Best map" note={names(spread.best)}><RankBadge rank={spread.best[0].rank} /></Tile>
          <Tile label="Lowest map" note={names(spread.worst)}><RankBadge rank={spread.worst[0].rank} /></Tile>
          <Tile label="Gap" note="Skill groups between them">{spread.spread}</Tile>
        </dl>
      )}
      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-map-ranks>
        {ranks.map((c) => (
          <li key={c.map} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
            {hasMapPage(c.map)
              ? <Link href={`/maps/${mapSlug(c.map)}`} className="min-w-0 truncate font-semibold text-blue-2 underline-offset-2 hover:underline">{mapLabel(c.map)}</Link>
              : <span className="min-w-0 truncate font-semibold text-silver">{mapLabel(c.map)}</span>}
            <span className="shrink-0 text-sm"><RankBadge rank={c.rank} /></span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-dim">{ranks.length} map{ranks.length === 1 ? "" : "s"} with a rank. Maps without one are not listed; we do not fill them in.</p>
    </>
  );
}

function Premier({ l }: { l: LeetifyProfile }) {
  const r = l.ranks.premier, t = r === null ? null : premierTier(r);
  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Tile label="Premier CS Rating" note={t ? `${t.name} tier` : "No Premier rating reported"}>
        {r === null ? NONE : <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ background: t?.color }} />{int(r)}</span>}
      </Tile>
      <Tile label="Tier range">{t ? (t.to === null ? `${int(t.from)} and above` : `${int(t.from)} to ${int(t.to)}`) : NONE}</Tile>
      <Tile label="To next colour" note={t && t.toNext === null ? "Top colour tier" : undefined}>{t && t.toNext !== null ? `${int(t.toNext)} points` : t ? "—" : NONE}</Tile>
    </dl>
  );
}

function Wingman({ l }: { l: LeetifyProfile }) {
  const r = l.ranks.wingman;
  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Tile label="Wingman skill group" note={r === null ? "No Wingman rank reported" : `Skill group ${r} of 18`}>{r === null ? NONE : <RankBadge rank={r} />}</Tile>
      <Tile label="Premier CS Rating">{l.ranks.premier === null ? NONE : int(l.ranks.premier)}</Tile>
      <Tile label="Competitive maps ranked">{l.ranks.competitive.length || NONE}</Tile>
    </dl>
  );
}

const OUTCOME = { win: { text: "Win", cls: "badge-ok" }, loss: { text: "Loss", cls: "badge-danger" }, tie: { text: "Tie", cls: "" } } as const;
function WinRate({ l }: { l: LeetifyProfile }) {
  const f = recentForm(l.recentMatches);
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Win rate" note="All matches Leetify analysed">{l.winrate === null ? NONE : `${Math.round(l.winrate * 100)}%`}</Tile>
        <Tile label="Matches analysed" note={l.firstMatchDate ? `Since ${utcDate(l.firstMatchDate)}` : undefined}>{l.totalMatches === null ? NONE : int(l.totalMatches)}</Tile>
        <Tile label={`Last ${f.decided || l.recentMatches.length} matches`} note={f.winPct === null ? undefined : `${f.winPct}% won`}>{f.decided ? `${f.win}W ${f.loss}L${f.tie ? ` ${f.tie}T` : ""}` : NONE}</Tile>
        <Tile label="Most played recently">{f.perMap[0] ? mapLabel(f.perMap[0].map) : NONE}</Tile>
      </dl>
      {l.recentMatches.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line" data-recent-matches>
          {l.recentMatches.map((m, i) => (
            <li key={`${m.finishedAt}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <span className={`badge ${m.outcome ? OUTCOME[m.outcome].cls : ""}`}>{m.outcome ? OUTCOME[m.outcome].text : "Result n/a"}</span>
              <span className="font-semibold text-silver">{m.map ? mapLabel(m.map) : "Unknown map"}</span>
              {m.score && <span className="mono text-silver">{m.score[0]}–{m.score[1]}</span>}
              <span className="ml-auto text-xs text-dim">{m.source ? `${m.source} · ` : ""}{utcDate(m.finishedAt)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-dim">A small sample of recent matches says little about skill. The overall win rate covers only matches Leetify has analysed, not every match on the account.</p>
    </>
  );
}

function Aim({ l }: { l: LeetifyProfile }) {
  const v = (n: number | null, f: (n: number) => string) => (n === null ? NONE : f(n));
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile label="Aim rating" note="Leetify score, 0–100">{v(l.rating.aim, (n) => String(Math.round(n)))}</Tile>
        <Tile label="Positioning" note="Leetify score, 0–100">{v(l.rating.positioning, (n) => String(Math.round(n)))}</Tile>
        <Tile label="Utility" note="Leetify score, 0–100">{v(l.rating.utility, (n) => String(Math.round(n)))}</Tile>
        <Tile label="Time to damage" note="Lower is faster">{v(l.stats.reactionTimeMs, (n) => `${Math.round(n)} ms`)}</Tile>
        <Tile label="Crosshair placement" note="Degrees off target; lower is better">{v(l.stats.preaim, (n) => `${n.toFixed(2)}°`)}</Tile>
        <Tile label="Headshot accuracy">{v(l.stats.accuracyHead, (n) => `${n.toFixed(1)}%`)}</Tile>
        <Tile label="Accuracy, enemy spotted">{v(l.stats.accuracyEnemySpotted, (n) => `${n.toFixed(1)}%`)}</Tile>
        <Tile label="Spray accuracy">{v(l.stats.sprayAccuracy, (n) => `${n.toFixed(1)}%`)}</Tile>
        <Tile label="Counter-strafing">{v(l.stats.counterStrafing, (n) => `${n.toFixed(1)}%`)}</Tile>
      </dl>
      <p className="mt-3 text-xs text-dim">These are Leetify’s measurements from analysed matches. High numbers are not evidence of cheating, and low numbers are not evidence against it.</p>
    </>
  );
}

function Body({ mode, r }: { mode: Exclude<Mode, "compare">; r: Looked }) {
  const lf = r.profile.insights?.leetify;
  const name = r.profile.summary?.personaName ?? "this account";
  if (!lf || lf.state !== "ok") return <NoData state={lf ? (lf.state as Exclude<LeetifyResult["state"], "ok">) : "unavailable"} name={name} />;
  const l = lf.profile;
  return (
    <>
      {mode === "maps" && <MapRanks l={l} />}
      {mode === "premier" && <Premier l={l} />}
      {mode === "wingman" && <Wingman l={l} />}
      {mode === "winrate" && <WinRate l={l} />}
      {mode === "aim" && <Aim l={l} />}
      <p className="mt-3 text-xs text-dim">Fetched {utcDate(lf.fetchedAt)} (UTC). Ranks are as recent as Leetify’s last sync of this player’s matches.</p>
      <LeetifyAttribution profileUrl={l.profileUrl} />
    </>
  );
}

function ok(r: Looked): LeetifyProfile | null { const lf = r.profile.insights?.leetify; return lf && lf.state === "ok" ? lf.profile : null; }

function Compare({ a, b }: { a: Looked; b: Looked }) {
  const la = ok(a), lb = ok(b);
  const maps = [...new Set([...(la?.ranks.competitive ?? []), ...(lb?.ranks.competitive ?? [])].map((c) => c.map))].sort((x, y) => mapLabel(x).localeCompare(mapLabel(y)));
  const cell = (l: LeetifyProfile | null, f: (l: LeetifyProfile) => ReactNode) => (l ? f(l) : <span className="text-mute">No data</span>);
  const row = (label: string, f: (l: LeetifyProfile) => ReactNode) => (
    <tr key={label} className="border-t border-line"><th scope="row" className="break-words py-2 pr-2 text-left align-top text-xs font-semibold text-dim sm:text-sm">{label}</th><td className="break-words py-2 pr-2 align-top text-xs sm:text-sm">{cell(la, f)}</td><td className="break-words py-2 align-top text-xs sm:text-sm">{cell(lb, f)}</td></tr>
  );
  const rankOn = (l: LeetifyProfile, m: string): ReactNode => { const c = l.ranks.competitive.find((x) => x.map === m); return c ? <RankBadge rank={c.rank} /> : NONE; };
  return (
    <>
      {[a, b].map((r, i) => { const lf = r.profile.insights?.leetify; return lf && lf.state !== "ok" ? <div key={i} className="mb-3"><NoData state={lf.state as Exclude<LeetifyResult["state"], "ok">} name={r.profile.summary?.personaName ?? "this account"} /></div> : null; })}
      <div className="overflow-x-auto">
        <table className="w-full table-fixed" data-rank-compare>
          <thead><tr><th className="w-[26%] sm:w-40" /><th className="pb-2 pr-2 text-left align-top"><Who r={a} /></th><th className="pb-2 text-left align-top"><Who r={b} /></th></tr></thead>
          <tbody>
            {row("Premier CS Rating", (l) => (l.ranks.premier === null ? NONE : int(l.ranks.premier)))}
            {row("Wingman", (l) => (l.ranks.wingman === null ? NONE : <RankBadge rank={l.ranks.wingman} />))}
            {row("FACEIT", (l) => (l.ranks.faceit !== null ? `Level ${l.ranks.faceit}${l.ranks.faceitElo !== null ? ` · ${int(l.ranks.faceitElo)} Elo` : ""}` : l.ranks.faceitElo !== null ? `${int(l.ranks.faceitElo)} Elo` : NONE))}
            {row("Win rate", (l) => (l.winrate === null ? NONE : `${Math.round(l.winrate * 100)}%`))}
            {row("Matches analysed", (l) => (l.totalMatches === null ? NONE : int(l.totalMatches)))}
            {maps.map((m) => row(mapLabel(m), (l) => rankOn(l, m)))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-dim">Shown side by side as Leetify reports them. Different ranks do not mean either player is doing anything wrong.</p>
      <LeetifyAttribution profileUrl={la?.profileUrl ?? lb?.profileUrl} />
    </>
  );
}

const LABEL = "Steam profile URL, custom URL or SteamID";
const PLACEHOLDER = "https://steamcommunity.com/id/example or 7656119…";
const NOTE = "Steam identifies the account; ranks come from the player’s public Leetify profile. Valve does not publish ranks, so players without one show no data.";

export function RankLookup({ mode }: { mode: Mode }) {
  const c = COPY[mode];
  const id = useId();
  const two = mode === "compare";
  const [input, setInput] = useState("");
  const [input2, setInput2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Looked[] | null>(null);

  async function run(first: string, second: string) {
    const values = (two ? [first, second] : [first]).map((v) => v.trim());
    if (values.some((v) => !v) || busy) return;
    if (two && values[0].toLowerCase() === values[1].toLowerCase()) { setError("Enter two different players."); return; }
    setBusy(true); setError(null); setResult(null);
    const out: Looked[] = [];
    for (const v of values) {
      const r = await doLookup(v, true);
      if (!r.ok) { setBusy(false); setError(two ? `${v}: ${r.error}` : r.error); return; }
      out.push(r.data);
    }
    setBusy(false);
    if (two && out[0].steamId === out[1].steamId) { setError("Both entries are the same Steam account."); return; }
    setResult(out); track("tool_complete", c.tool);
  }

  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const q = sp.get("q"), q2 = sp.get("vs");
    if (q) setInput(q);
    if (q2) setInput2(q2);
    if (q && (!two || q2)) void run(q, q2 ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const field = (fid: string, label: string, value: string, set: (v: string) => void) => (
    <div className="min-w-0 flex-1">
      <label htmlFor={fid} className="label">{label}</label>
      <input id={fid} className="input mono w-full" value={value} onChange={(e) => set(e.target.value)} placeholder={PLACEHOLDER} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={!!error} aria-describedby={`${id}-msg`} required maxLength={200} />
    </div>
  );
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); void run(input, input2); }} noValidate>
        <div className={`flex flex-col gap-2 ${two ? "lg:flex-row" : "sm:flex-row"} sm:items-end`}>
          {field(id, two ? "First player" : LABEL, input, setInput)}
          {two && field(`${id}-b`, "Second player", input2, setInput2)}
          <button className="btn btn-primary shrink-0" type="submit" disabled={busy} aria-busy={busy}>{c.cta}</button>
        </div>
        <p id={`${id}-msg`} className={`mt-2 text-sm ${error ? "text-danger" : "text-dim"}`} role={error ? "alert" : undefined}>{error ?? NOTE}</p>
      </form>
      {busy && <LookupPending label="Checking…" />}
      {result && (
        <div className="mt-6 border-t border-line pt-6" aria-live="polite" data-rank-result={mode}>
          {two ? <Compare a={result[0]} b={result[1]} /> : (<><div className="mb-4"><Who r={result[0]} /></div><Body mode={mode as Exclude<Mode, "compare">} r={result[0]} /></>)}
        </div>
      )}
    </div>
  );
}

export function MapRankChecker() { return <RankLookup mode="maps" />; }
export function PremierRatingChecker() { return <RankLookup mode="premier" />; }
export function WingmanRankChecker() { return <RankLookup mode="wingman" />; }
export function WinRateChecker() { return <RankLookup mode="winrate" />; }
export function AimStatsChecker() { return <RankLookup mode="aim" />; }
export function RankComparison() { return <RankLookup mode="compare" />; }
