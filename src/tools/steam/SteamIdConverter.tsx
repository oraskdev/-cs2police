"use client";
import { useMemo, useState } from "react";
import { allFormats, parseSteamInput } from "@/lib/steam/ids";
import { ResultRow, track } from "@/components/client-ui";
import { useLocale, useT } from "@/i18n/client";
import { localizedPath } from "@/i18n/pages";

/** Pure client-side conversion: nothing leaves the browser. */
export default function SteamIdConverter() {
  const [input, setInput] = useState("");
  const t = useT();
  const locale = useLocale();
  const parsed = useMemo(() => (input.trim() ? parseSteamInput(input) : null), [input]);
  const f = parsed?.kind === "steamid64" ? allFormats(parsed.steamId64) : null;
  return (
    <div>
      <label htmlFor="sid-in" className="label">{t("sid.label", "SteamID in any format")}</label>
      <input id="sid-in" className="input mono" value={input} onChange={(e) => setInput(e.target.value)} onBlur={() => f && track("tool_complete", "steamid-converter")} placeholder={t("sid.placeholder", "76561197960287930, STEAM_1:0:11101 or [U:1:22202]")} autoComplete="off" spellCheck={false} maxLength={200} aria-describedby="sid-msg" aria-invalid={parsed?.kind === "invalid"} />
      <p id="sid-msg" className={`mt-2 text-sm ${parsed?.kind === "invalid" ? "text-danger" : "text-dim"}`} role={parsed?.kind === "invalid" ? "alert" : undefined}>
        {parsed?.kind === "invalid" ? (locale === "en" ? parsed.reason : t("sid.invalid", "This does not look like a SteamID64, STEAM_X:Y:Z, [U:1:N] or a steamcommunity.com profile link.")) : parsed?.kind === "vanity" ? t("sid.vanity", "That is a custom URL, which only Steam can resolve. Use the SteamID Finder for custom URLs.") : t("sid.note", "Converted instantly in your browser. Nothing is sent to our servers.")}
      </p>
      {parsed?.kind === "vanity" && <a className="btn btn-ghost mt-3" href={`${localizedPath(locale, "/steamid-finder")}?q=${encodeURIComponent(input.trim())}`}>{t("sid.openFinder", "Open in SteamID Finder")}</a>}
      {f && (
        <div className="mt-5" aria-live="polite">
          <ResultRow label={t("sid.64", "SteamID64 (community ID)")} value={f.steamId64} copy={f.steamId64} />
          <ResultRow label="SteamID3" value={f.steamId3} copy={f.steamId3} />
          <ResultRow label={t("sid.2", "SteamID2 (CS2 / Source 2)")} value={f.steamId2} copy={f.steamId2} />
          <ResultRow label={t("sid.2legacy", "SteamID2 (legacy universe 0)")} value={f.steamId2Legacy} copy={f.steamId2Legacy} />
          <ResultRow label={t("sid.account", "Account ID (32-bit)")} value={f.accountId} copy={String(f.accountId)} />
          <ResultRow label={t("sid.hex", "Hexadecimal")} value={f.hex} copy={f.hex} />
          <ResultRow label={t("sid.link", "Profile link")} value={f.profileUrl} copy={f.profileUrl} />
        </div>
      )}
    </div>
  );
}
