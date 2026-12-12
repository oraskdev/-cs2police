"use client";
import { useEffect, useId, useState } from "react";
import type { ProfileResult } from "@/lib/steam/api";
import { allFormats } from "@/lib/steam/ids";
import { ResultRow, track } from "@/components/client-ui";
import { LookupPending } from "@/components/LookupPending";
import { ProfileCard } from "./ProfileCard";
import { useT } from "@/i18n/client";

type Mode = "profile" | "vac" | "game" | "finder" | "vanity";
type Result = { steamId: string; resolvedFrom: "steamid" | "vanity"; profile: ProfileResult };

export const COPY: Record<Mode, { label: string; placeholder: string; cta: string; tool: string }> = {
  profile: { label: "Steam profile URL, custom URL or SteamID", placeholder: "https://steamcommunity.com/id/example or 7656119…", cta: "Check profile", tool: "steam-profile-checker" },
  vac: { label: "Steam profile URL or SteamID to check for bans", placeholder: "https://steamcommunity.com/profiles/7656119…", cta: "Check VAC status", tool: "vac-ban-checker" },
  game: { label: "Steam profile URL or SteamID to check for game bans", placeholder: "https://steamcommunity.com/profiles/7656119…", cta: "Check game bans", tool: "steam-game-ban-checker" },
  finder: { label: "Steam profile URL or custom URL name", placeholder: "https://steamcommunity.com/id/example", cta: "Find SteamID", tool: "steamid-finder" },
  vanity: { label: "Custom URL name (the part after /id/)", placeholder: "example", cta: "Resolve custom URL", tool: "steam-vanity-url-resolver" },
};

const NETWORK_ERROR = "Network error — nothing was looked up. Check your connection and try again.";

export async function doLookup(input: string, bareVanity = false): Promise<{ ok: true; data: Result } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input, bareVanity }) });
    const j = await res.json();
    return res.ok ? { ok: true, data: j } : { ok: false, error: j.error ?? "Lookup failed." };
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
}

export function SteamLookup({ mode }: { mode: Mode }) {
  const t = useT();
  const base = COPY[mode];
  const c = { ...base, label: t(`lookup.${mode}.label`, base.label), placeholder: t(`lookup.${mode}.placeholder`, base.placeholder), cta: t(`lookup.${mode}.cta`, base.cta) };
  const id = useId();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function run(value: string) {
    if (!value.trim() || busy) return;
    setBusy(true); setError(null); setResult(null);
    const r = await doLookup(value.trim(), mode === "vanity" || mode === "finder" || mode === "profile");
    setBusy(false);
    if (r.ok) { setResult(r.data); track("tool_complete", c.tool); } else setError(r.error === NETWORK_ERROR ? t("lookup.network", NETWORK_ERROR) : r.error);
  }

  useEffect(() => {
    // ?q= from the home page hero and search; ?id= from the localized report page.
    const sp = new URLSearchParams(location.search);
    const q = sp.get("q") ?? (mode === "profile" ? sp.get("id") : null);
    if (q) { setInput(q); void run(q); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const f = result ? allFormats(result.steamId) : null;
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); void run(input); }} noValidate>
        <label htmlFor={id} className="label">{c.label}</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id={id} className="input mono flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder={c.placeholder} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={!!error} aria-describedby={`${id}-msg`} required pattern=".*\S.*" maxLength={200} />
          <button className="btn btn-primary" type="submit" disabled={busy} aria-busy={busy}>{c.cta}</button>
        </div>
        <p id={`${id}-msg`} className={`mt-2 text-sm ${error ? "text-danger" : "text-dim"}`} role={error ? "alert" : undefined}>
          {error ?? t("lookup.note", "We read public data from the official Steam Web API. Only steamcommunity.com links are accepted; nothing is posted to Steam.")}
        </p>
      </form>

      {busy && <LookupPending label={t("lookup.checking", "Checking…")} />}
      {result && f && (
        <div className="mt-6 border-t border-line pt-6" aria-live="polite">
          {(mode === "finder" || mode === "vanity") && (
            <div className="mb-6">
              {result.resolvedFrom === "vanity" && <p className="mb-2 text-sm text-mute">{t("lookup.resolved", "Custom URL resolved by Steam to:")}</p>}
              <ResultRow label="SteamID64" value={f.steamId64} copy={f.steamId64} />
              <ResultRow label="SteamID3" value={f.steamId3} copy={f.steamId3} />
              <ResultRow label="SteamID2" value={f.steamId2} copy={f.steamId2} />
              <ResultRow label={t("ids.accountId", "Account ID (friend ID)")} value={f.accountId} copy={String(f.accountId)} />
              <ResultRow label={t("ids.profileUrl", "Permanent profile link")} value={f.profileUrl} copy={f.profileUrl} />
            </div>
          )}
          <ProfileCard p={result.profile} focus={mode === "vac" ? "vac" : mode === "game" ? "game" : undefined} />
        </div>
      )}
    </div>
  );
}

export function ProfileChecker() { return <SteamLookup mode="profile" />; }
export function VacChecker() { return <SteamLookup mode="vac" />; }
export function GameBanChecker() { return <SteamLookup mode="game" />; }
export function SteamIdFinder() { return <SteamLookup mode="finder" />; }
export function VanityResolver() { return <SteamLookup mode="vanity" />; }
