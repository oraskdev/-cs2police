"use client";
import Link from "next/link";
import type { ProfileResult } from "@/lib/steam/api";
import { CopyButton } from "@/components/client-ui";
import { InsightsPanels, TrustScoreBlock } from "./PlayerInsights";

function fmtDate(unix: number) {
  return new Date(unix * 1000).toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

export function BanSummary({ p, focus }: { p: ProfileResult; focus?: "vac" | "game" }) {
  const b = p.bans;
  if (!b) return <p className="rounded-lg border border-dashed border-line-2 p-3 text-sm text-mute">Ban data unavailable — Steam did not return ban information for this lookup. This is not the same as “no bans”.</p>;
  const lastBan = b.vacBanned || b.numberOfGameBans > 0 ? `${b.daysSinceLastBan} day${b.daysSinceLastBan === 1 ? "" : "s"} since the most recent ban` : null;
  const cell = "rounded-xl border p-3";
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={`${cell} ${b.vacBanned ? "border-[#7a2d3a] bg-[rgba(255,107,107,.08)]" : "border-line"} ${focus === "vac" ? "ring-2 ring-blue" : ""}`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-dim">VAC bans on record</p>
          <p className="mono mt-1 text-2xl font-bold">{b.numberOfVacBans}</p>
          <p className="text-xs text-mute">{b.vacBanned ? "Across all VAC-secured games — not necessarily CS2" : "None reported by Steam"}</p>
        </div>
        <div className={`${cell} ${b.numberOfGameBans > 0 ? "border-[#7a5b10] bg-[rgba(251,191,36,.07)]" : "border-line"} ${focus === "game" ? "ring-2 ring-blue" : ""}`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-dim">Game bans on record</p>
          <p className="mono mt-1 text-2xl font-bold">{b.numberOfGameBans}</p>
          <p className="text-xs text-mute">{b.numberOfGameBans > 0 ? "Issued by a game developer — the game is not disclosed" : "None reported by Steam"}</p>
        </div>
        <div className={`${cell} border-line`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-dim">Community ban</p>
          <p className="mono mt-1 text-2xl font-bold">{b.communityBanned ? "Yes" : "No"}</p>
          <p className="text-xs text-mute">Steam Community restriction</p>
        </div>
        <div className={`${cell} border-line`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-dim">Trade / economy ban</p>
          <p className="mono mt-1 text-2xl font-bold capitalize">{b.economyBan === "none" ? "No" : b.economyBan}</p>
          <p className="text-xs text-mute">As reported by Steam</p>
        </div>
      </div>
      {lastBan && <p className="mt-3 text-sm text-mute">{lastBan}. Steam does not say which game a ban applies to, so a ban here does not prove a CS2 ban.</p>}
    </div>
  );
}

export function ProfileCard({ p, focus, showActions = true }: { p: ProfileResult; focus?: "vac" | "game"; showActions?: boolean }) {
  const s = p.summary;
  const when = new Date(p.fetchedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  if (p.unavailable === "no_api_key" || p.unavailable === "provider_error") {
    return (
      <div role="status" className="rounded-xl border border-dashed border-line-2 p-5">
        <p className="display text-lg font-semibold">Steam data unavailable</p>
        <p className="mt-1 text-sm text-mute">{p.unavailable === "no_api_key" ? "Steam lookups are not configured on this server." : "Steam did not respond just now."} We could not load this profile, so no result is shown. SteamID: <span className="mono">{p.steamId}</span></p>
      </div>
    );
  }
  if (!s) {
    return (
      <div role="status" className="rounded-xl border border-dashed border-line-2 p-5">
        <p className="display text-lg font-semibold">No profile found</p>
        <p className="mt-1 text-sm text-mute">Steam has no public record for <span className="mono">{p.steamId}</span>. Check the ID and try again.</p>
      </div>
    );
  }
  const isPublic = s.visibility === 3;
  return (
    <div className="rise">
      {p.featuredProfile && <p className="mb-4 rounded-lg border border-green-400/30 bg-green-500/10 px-4 py-2 text-sm text-emerald-100"><strong>Formally known pro-player account</strong> <span className="text-xs">— site-owner note, not independently verified.</span></p>}
      <div className="flex flex-wrap items-start gap-4">
        {s.avatar ? <img src={s.avatar} alt="" width={84} height={84} className="h-[84px] w-[84px] rounded-xl border border-line-2" /> : <div className="h-[84px] w-[84px] rounded-xl border border-line-2 bg-ink" aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <p className="display break-words text-2xl font-bold">{s.personaName}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-mute">
            <span className="mono">{s.steamId}</span>
            <CopyButton value={s.steamId} label="Copy ID" />
            <span className={`badge ${isPublic ? "badge-blue" : ""}`}>{isPublic ? "Public profile" : "Private or limited profile"}</span>
          </p>
          <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <div className="flex gap-2"><dt className="text-dim">Account created</dt><dd className="text-silver">{s.timeCreated ? fmtDate(s.timeCreated) : <span className="text-mute">Not shared (profile is private)</span>}</dd></div>
            <div className="flex gap-2"><dt className="text-dim">Data fetched</dt><dd className="text-silver">{when} UTC{p.fromCache ? " (cached)" : ""}</dd></div>
          </dl>
        </div>
      </div>
      {p.insights && <TrustScoreBlock trust={p.insights.trust} />}
      <div className="mt-5"><BanSummary p={p} focus={focus} /></div>
      <InsightsPanels p={p} />
      <p className="mt-4 text-xs leading-relaxed text-dim">Source: Steam Web API (GetPlayerSummaries, GetPlayerBans), fetched {when} UTC. A private profile, a new account or an old ban is not proof of cheating, and a clean record is not proof of fair play.</p>
      {showActions && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={`/report-now?id=${s.steamId}`} className="btn btn-primary" rel="nofollow">Prepare a report</Link>
          <a href={s.profileUrl} target="_blank" rel="noopener nofollow" className="btn btn-ghost">Open Steam profile</a>
          <Link href={`/lookup/${s.steamId}`} className="btn btn-ghost" rel="nofollow">Full result page</Link>
        </div>
      )}
    </div>
  );
}
