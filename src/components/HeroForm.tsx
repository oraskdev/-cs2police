"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** The one above-the-fold action: paste a profile, start a report (or just check the player). */
export function HeroForm() {
  const router = useRouter();
  const [v, setV] = useState("");
  const go = (path: string) => { if (v.trim()) router.push(`${path}?${path.includes("report") ? "id" : "q"}=${encodeURIComponent(v.trim())}`); };
  return (
    <form className="cut relative bg-[linear-gradient(135deg,#33507d,#24385a_40%,#428dff)] p-px" onSubmit={(e) => { e.preventDefault(); go("/report-cs2-player"); }}>
      <div className="cut bg-ink-2 p-4 md:p-5">
        <label htmlFor="hero-in" className="eyebrow block">Steam profile URL or SteamID</label>
        <div className="mt-2 flex flex-col gap-2 md:flex-row">
          <input id="hero-in" className="input mono !min-h-[52px] flex-1 !text-base" value={v} onChange={(e) => setV(e.target.value)} placeholder="steamcommunity.com/profiles/7656119…" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={200} required />
          <button type="submit" className="btn btn-primary !min-h-[52px] !px-6 !text-base">Prepare report</button>
          <button type="button" className="btn btn-ghost !min-h-[52px]" onClick={() => go("/steam-profile-checker")}>Check player</button>
        </div>
        <p className="mt-2.5 text-sm text-dim">Free. No account needed. You submit the report yourself in Steam — we never do it for you.</p>
      </div>
    </form>
  );
}
