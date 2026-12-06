"use client";
import type { ReactNode } from "react";
import type { ProfileResult } from "@/lib/steam/api";
import type { Datum, PlayerInsights } from "@/lib/steam/insights";
import type { LeetifyProfile, LeetifyResult } from "@/lib/leetify";
import { formatEffect, NOT_ENOUGH_DATA, TRUST_DISCLAIMER, TRUST_METHOD, TRUST_NAME, type TrustBand, type TrustResult } from "@/lib/trust-score";

const nf = new Intl.NumberFormat("en-GB");
const int = (n: number) => nf.format(Math.round(n));
const hours = (min: number) => `${nf.format(Math.round((min / 60) * 10) / 10)} h`;
const utcDate = (iso: string | number) => new Date(iso).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const utcDateTime = (iso: string) => `${new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC`;
const pct = (a: number | null, b: number | null, digits = 1) => (a !== null && b !== null && b > 0 ? `${((a / b) * 100).toFixed(digits)}%` : null);

const PRIVATE = <span className="text-mute">Private / not shared</span>;
const UNAVAILABLE = <span className="text-mute">Unavailable right now</span>;
const NO_VALUE = <span className="text-mute">Not reported</span>;

function datum<T>(d: Datum<T>, render: (v: T) => ReactNode): ReactNode {
  return d.state === "ok" ? render(d.value) : d.state === "not_shared" ? PRIVATE : UNAVAILABLE;
}

function Tile({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-line p-3">
      <dt className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</dt>
      <dd className="mono mt-1 break-words text-lg font-bold text-silver">{children}</dd>
      {note && <dd className="mt-0.5 text-xs text-mute">{note}</dd>}
    </div>
  );
}

function Section({ title, eyebrow, children }: { title: string; eyebrow?: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t border-line pt-5">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h3 className="display text-lg font-bold">{title}</h3>
      {children}
    </section>
  );
}

/* ───────────────────────────── Trust Score ───────────────────────────── */

const BAND_STYLE: Record<TrustBand, { stroke: string; badge: string }> = {
  established: { stroke: "var(--color-ok)", badge: "badge-ok" },
  typical: { stroke: "var(--color-blue)", badge: "badge-blue" },
  mixed: { stroke: "var(--color-warn)", badge: "badge-warn" },
  high_risk: { stroke: "var(--color-danger)", badge: "badge-danger" },
};
const CONFIDENCE_TEXT = { high: "High confidence", medium: "Medium confidence", low: "Low confidence" } as const;

function Ring({ score, band }: { score: number | null; band: TrustBand | null }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0" role="img" aria-label={score === null ? NOT_ENOUGH_DATA : `${TRUST_NAME}: ${score} out of 100`}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-line)" strokeWidth="9" />
      {score !== null && band && <circle cx="50" cy="50" r={r} fill="none" stroke={BAND_STYLE[band].stroke} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 50 50)" />}
      <text x="50" y={score === null ? 56 : 54} textAnchor="middle" fill="var(--color-silver)" fontSize={score === null ? 22 : 28} fontWeight="700" fontFamily="var(--font-mono)">{score === null ? "—" : score}</text>
      {score !== null && <text x="50" y="68" textAnchor="middle" fill="var(--color-dim)" fontSize="9" fontFamily="var(--font-mono)">/ 100</text>}
    </svg>
  );
}

export function TrustScoreBlock({ trust }: { trust: TrustResult }) {
  const scored = trust.score !== null && trust.band !== null;
  const up = trust.factors.filter((f) => f.effect > 0), down = trust.factors.filter((f) => f.effect < 0), flat = trust.factors.filter((f) => f.effect === 0);
  return (
    <section aria-labelledby="trust-title" className="mt-5 rounded-xl border border-line-2 bg-[rgba(66,141,255,.05)] p-4">
      <div className="flex flex-wrap items-center gap-4">
        <Ring score={trust.score} band={trust.band} />
        <div className="min-w-0 flex-1 basis-56">
          <p className="eyebrow">Our estimate</p>
          <h3 id="trust-title" className="display text-xl font-bold">{TRUST_NAME}</h3>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            {scored ? <span className={`badge ${BAND_STYLE[trust.band!].badge}`}>{trust.bandLabel}</span> : <span className="badge">{NOT_ENOUGH_DATA}</span>}
            {scored && <span className="badge">{CONFIDENCE_TEXT[trust.confidence]}</span>}
          </p>
          <p className="mt-2 text-sm text-mute">{TRUST_DISCLAIMER}</p>
        </div>
      </div>
      {!scored && <p className="mt-3 text-sm text-mute">This account does not share enough public information for an estimate. That is a privacy setting, not a risk signal.</p>}
      {trust.cap && scored && <p className="mt-3 text-sm text-mute">{trust.cap.reason}</p>}
      {trust.missing.length > 0 && <p className="mt-3 text-sm text-mute"><span className="font-semibold text-silver">Not available for this account:</span> {trust.missing.join(", ")}. Missing data neither adds nor removes points; it lowers confidence.</p>}

      <details className="mt-3 rounded-lg border border-line p-3" open={scored}>
        <summary className="cursor-pointer text-sm font-semibold text-silver">What moved the score ({trust.factors.length} factor{trust.factors.length === 1 ? "" : "s"})</summary>
        {trust.factors.length === 0 ? <p className="mt-2 text-sm text-mute">No factors could be evaluated.</p> : (
          <ul className="mt-2 space-y-2">
            {[...down, ...up, ...flat].map((f, i) => (
              <li key={`${f.key}-${i}`} className="flex items-start gap-3 text-sm">
                <span className={`mono mt-0.5 w-12 shrink-0 rounded-md border px-1 py-0.5 text-center text-xs font-bold ${f.effect > 0 ? "border-[#1f6b3d] text-[#bbf7d0]" : f.effect < 0 ? "border-[#7a2d3a] text-[#ffd4d4]" : "border-line-2 text-mute"}`}>
                  <span className="sr-only">{f.effect > 0 ? "Raised the score by " : f.effect < 0 ? "Lowered the score by " : "No change: "}</span>{formatEffect(f.effect)}
                </span>
                <span className="min-w-0"><span className="font-semibold text-silver">{f.label}</span><span className="block text-mute">{f.detail}</span></span>
              </li>
            ))}
          </ul>
        )}
      </details>

      <details className="mt-2 rounded-lg border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold text-silver">How this score is calculated</summary>
        <div className="mt-2 space-y-3 text-sm text-mute">
          {TRUST_METHOD.map((m) => (
            <div key={m.heading}>
              <p className="font-semibold text-silver">{m.heading}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{m.rows.map((row) => <li key={row}>{row}</li>)}</ul>
            </div>
          ))}
          <p>The same inputs always produce the same score. Valve’s real Trust Factor is private to Valve and cannot be read by any website.</p>
        </div>
      </details>
    </section>
  );
}

/* ───────────────────────────── Account overview ───────────────────────────── */

function countryName(code: string): string {
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { return code; }
}

function ageText(unix: number, nowIso: string): string {
  const days = Math.max(0, Math.floor((Date.parse(nowIso) / 1000 - unix) / 86400));
  if (days < 60) return `${days} day${days === 1 ? "" : "s"}`;
  if (days < 730) return `${Math.floor(days / 30.44)} months`;
  return `${(days / 365.25).toFixed(1)} years`;
}

export function AccountOverview({ p, x }: { p: ProfileResult; x: PlayerInsights }) {
  const s = p.summary;
  if (!s) return null;
  const cs2 = x.games.state === "ok" ? x.games.value.cs2 : null;
  const hiddenPlaytime = <span className="text-mute">Not shared or none recorded</span>;
  return (
    <Section title="Account overview" eyebrow="Public Steam data">
      <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Account age" note={s.timeCreated ? `Created ${utcDate(s.timeCreated * 1000)}` : undefined}>{s.timeCreated ? ageText(s.timeCreated, x.fetchedAt) : PRIVATE}</Tile>
        <Tile label="Steam level">{datum(x.steamLevel, (v) => int(v))}</Tile>
        <Tile label="Country" note={s.countryCode ? "As set on the profile" : undefined}>{s.countryCode ? `${countryName(s.countryCode)} (${s.countryCode})` : PRIVATE}</Tile>
        <Tile label="Profile" note={s.profileConfigured === false ? "Community profile not set up" : undefined}>{s.visibility === 3 ? "Public" : "Private or limited"}</Tile>
        <Tile label="CS2 hours (total)" note={cs2 && cs2.totalMinutes > 0 ? "Includes CS:GO-era time" : undefined}>{datum(x.games, (g) => (!g.cs2 ? <span className="text-mute">CS2 not listed</span> : g.cs2.totalMinutes > 0 ? hours(g.cs2.totalMinutes) : hiddenPlaytime))}</Tile>
        <Tile label="CS2 hours (last 2 weeks)">{datum(x.games, (g) => (!g.cs2 ? <span className="text-mute">CS2 not listed</span> : g.cs2.totalMinutes > 0 ? hours(g.cs2.twoWeeksMinutes) : hiddenPlaytime))}</Tile>
        <Tile label="Games owned">{datum(x.games, (g) => int(g.count))}</Tile>
        <Tile label="Friends" note={x.friends.state === "ok" ? "Count only — the list is never shown" : undefined}>{datum(x.friends, (v) => int(v))}</Tile>
        <Tile label="Badges">{datum(x.badges, (b) => int(b.count))}</Tile>
        <Tile label="Steam XP">{datum(x.badges, (b) => (b.xp === null ? NO_VALUE : int(b.xp)))}</Tile>
      </dl>
    </Section>
  );
}

/* ───────────────────────────── CS2 lifetime stats (Steam) ───────────────────────────── */

export function Cs2Stats({ x }: { x: PlayerInsights }) {
  const d = x.cs2Stats;
  if (d.state !== "ok") {
    return (
      <Section title="CS2 lifetime stats" eyebrow="Public Steam data">
        <p className="mt-2 text-sm text-mute">{d.state === "not_shared" ? "Private / not shared — this account’s game details are not public, or it has no CS2 stats." : "Unavailable right now — Steam did not return game stats for this lookup."}</p>
      </Section>
    );
  }
  const v = d.value;
  const n = (k: number | null) => (k === null ? NO_VALUE : int(k));
  const kd = v.kills !== null && v.deaths !== null && v.deaths > 0 ? (v.kills / v.deaths).toFixed(2) : null;
  return (
    <Section title="CS2 lifetime stats" eyebrow="Public Steam data">
      <p className="mt-1 text-sm text-mute">Lifetime stats reported by Steam; includes CS:GO-era matches. Shown as information only — they never affect the Trust Score.</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Kills">{n(v.kills)}</Tile>
        <Tile label="Deaths">{n(v.deaths)}</Tile>
        <Tile label="K/D ratio">{kd ?? NO_VALUE}</Tile>
        <Tile label="Headshot %" note="Headshot kills ÷ kills">{pct(v.headshotKills, v.kills) ?? NO_VALUE}</Tile>
        <Tile label="Rounds won" note={v.roundsPlayed !== null ? `of ${int(v.roundsPlayed)} rounds played` : undefined}>{n(v.roundsWon)}</Tile>
        <Tile label="Round win rate">{pct(v.roundsWon, v.roundsPlayed) ?? NO_VALUE}</Tile>
        <Tile label="MVPs">{n(v.mvps)}</Tile>
        <Tile label="Accuracy" note="Shots hit ÷ shots fired">{pct(v.shotsHit, v.shotsFired) ?? NO_VALUE}</Tile>
      </dl>
    </Section>
  );
}

/* ───────────────────────────── Match performance (Leetify) ───────────────────────────── */

const CS2_RANKS = ["Silver I", "Silver II", "Silver III", "Silver IV", "Silver Elite", "Silver Elite Master", "Gold Nova I", "Gold Nova II", "Gold Nova III", "Gold Nova Master", "Master Guardian I", "Master Guardian II", "Master Guardian Elite", "Distinguished Master Guardian", "Legendary Eagle", "Legendary Eagle Master", "Supreme Master First Class", "Global Elite"];
const rankName = (r: number) => CS2_RANKS[r - 1] ?? `Rank ${r}`;
const mapLabel = (m: string) => { const t = m.replace(/^(de|cs|ar)_/, ""); return t.charAt(0).toUpperCase() + t.slice(1); };
const OUTCOME = { win: { text: "Win", cls: "badge-ok" }, loss: { text: "Loss", cls: "badge-danger" }, tie: { text: "Tie", cls: "" } } as const;
const linkCls = "font-bold underline underline-offset-2 text-silver hover:text-blue-2";

function LeetifyAttribution({ profileUrl }: { profileUrl?: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      {/* Official, unmodified "Data provided by Leetify" badge, as Leetify's API guidelines require. */}
      <a href="https://leetify.com/" target="_blank" rel="noopener nofollow" className="shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/leetify-badge-white.png" width={141} height={60} alt="Data provided by Leetify" loading="lazy" className="block h-[60px] w-[141px]" />
      </a>
      <p className="min-w-0 flex-1 text-xs leading-relaxed text-dim">
        {profileUrl && <><a href={profileUrl} target="_blank" rel="noopener nofollow" className={linkCls}>View on Leetify</a>. </>}
        CS2Police is not affiliated with or endorsed by Leetify. Metrics are shown as Leetify reports them and never affect the Trust Score.
      </p>
    </div>
  );
}

function LeetifyBody({ l, fetchedAt }: { l: LeetifyProfile; fetchedAt: string }) {
  const v = (n: number | null, f: (n: number) => string) => (n === null ? NO_VALUE : f(n));
  const comp = l.ranks.competitive;
  return (
    <>
      <p className="mt-1 text-sm text-mute">Match data from Leetify, fetched {utcDateTime(fetchedAt)}. Information only.</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Premier" note="CS Rating">{v(l.ranks.premier, int)}</Tile>
        <Tile label="FACEIT" note={l.ranks.faceit !== null && l.ranks.faceitElo !== null ? `${int(l.ranks.faceitElo)} Elo` : undefined}>{l.ranks.faceit !== null ? `Level ${l.ranks.faceit}` : l.ranks.faceitElo !== null ? `${int(l.ranks.faceitElo)} Elo` : NO_VALUE}</Tile>
        <Tile label="Wingman">{v(l.ranks.wingman, rankName)}</Tile>
        <Tile label="Leetify Rating">{v(l.ranks.leetify, (n) => `${n > 0 ? "+" : ""}${n.toFixed(2)}`)}</Tile>
        <Tile label="Win rate">{v(l.winrate, (n) => `${Math.round(n * 100)}%`)}</Tile>
        <Tile label="Matches analysed" note={l.firstMatchDate ? `First match ${utcDate(l.firstMatchDate)}` : undefined}>{v(l.totalMatches, int)}</Tile>
        <Tile label="Aim">{v(l.rating.aim, (n) => String(Math.round(n)))}</Tile>
        <Tile label="Positioning">{v(l.rating.positioning, (n) => String(Math.round(n)))}</Tile>
        <Tile label="Utility">{v(l.rating.utility, (n) => String(Math.round(n)))}</Tile>
        <Tile label="Time to Damage" note="Reaction time">{v(l.stats.reactionTimeMs, (n) => `${Math.round(n)} ms`)}</Tile>
        <Tile label="Crosshair Placement" note="Pre-aim">{v(l.stats.preaim, (n) => `${n.toFixed(2)}°`)}</Tile>
        <Tile label="Headshot Accuracy">{v(l.stats.accuracyHead, (n) => `${n.toFixed(1)}%`)}</Tile>
        <Tile label="Spotted Accuracy">{v(l.stats.accuracyEnemySpotted, (n) => `${n.toFixed(1)}%`)}</Tile>
        <Tile label="Spray Accuracy">{v(l.stats.sprayAccuracy, (n) => `${n.toFixed(1)}%`)}</Tile>
        <Tile label="Counter-Strafing">{v(l.stats.counterStrafing, (n) => `${n.toFixed(1)}%`)}</Tile>
      </dl>
      {comp.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold text-silver">Competitive ranks by map</h4>
          <ul className="mt-2 flex flex-wrap gap-2">
            {comp.map((c) => <li key={c.map} className="rounded-lg border border-line px-2.5 py-1 text-sm"><span className="text-dim">{mapLabel(c.map)}</span> <span className="font-semibold text-silver">{rankName(c.rank)}</span></li>)}
          </ul>
        </div>
      )}
      {l.recentMatches.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold text-silver">Recent matches</h4>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
            {l.recentMatches.map((m, i) => (
              <li key={`${m.finishedAt}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                <span className={`badge ${m.outcome ? OUTCOME[m.outcome].cls : ""}`}>{m.outcome ? OUTCOME[m.outcome].text : "Result n/a"}</span>
                <span className="font-semibold text-silver">{m.map ? mapLabel(m.map) : "Unknown map"}</span>
                {m.score && <span className="mono text-silver">{m.score[0]}–{m.score[1]}</span>}
                <span className="ml-auto text-xs text-dim">{m.source ? `${m.source} · ` : ""}{utcDate(m.finishedAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function MatchPerformance({ leetify }: { leetify: LeetifyResult }) {
  if (leetify.state === "disabled") return null;
  return (
    <Section title="Match performance" eyebrow="Match data from Leetify">
      {leetify.state === "ok" && <LeetifyBody l={leetify.profile} fetchedAt={leetify.fetchedAt} />}
      {leetify.state === "none" && <p className="mt-2 text-sm text-mute">No match data: this player has no public Leetify profile.</p>}
      {leetify.state === "private" && <p className="mt-2 text-sm text-mute">No match data: this player’s Leetify profile is not public, so nothing from it is shown.</p>}
      {leetify.state === "unavailable" && <p className="mt-2 text-sm text-mute">Match data is unavailable right now — Leetify did not answer. Nothing is shown rather than guessing.</p>}
      <LeetifyAttribution profileUrl={leetify.state === "ok" ? leetify.profile.profileUrl : undefined} />
    </Section>
  );
}

/** Everything the player check adds below the ban summary. */
export function InsightsPanels({ p }: { p: ProfileResult }) {
  const x = p.insights;
  if (!x || !p.summary) return null;
  return (
    <>
      <AccountOverview p={p} x={x} />
      <Cs2Stats x={x} />
      <MatchPerformance leetify={x.leetify} />
      <p className="mt-5 text-xs leading-relaxed text-dim">
        Account data: Steam Web API (GetSteamLevel, GetOwnedGames, GetFriendList, GetBadges, GetUserStatsForGame), fetched {utcDateTime(x.fetchedAt)}{x.fromCache ? " (cached)" : ""}.
        “Private / not shared” means the owner’s privacy settings hide that value; it is never estimated.
      </p>
    </>
  );
}
