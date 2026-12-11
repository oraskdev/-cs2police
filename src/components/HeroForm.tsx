"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useT } from "@/i18n/client";
import { localizedPath } from "@/i18n/pages";

/** The one above-the-fold action: paste a profile, start a report (or just check the player). */
export function HeroForm({ showRewardLink = false }: { showRewardLink?: boolean }) {
  const router = useRouter();
  const [v, setV] = useState("");
  const [preview, setPreview] = useState<{ name: string; avatar: string | null; steamId: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const t = useT();
  const locale = useLocale();

  const go = (path: string) => {
    if (!v.trim()) return;
    router.push(`${localizedPath(locale, path)}?${path.includes("report") ? "id" : "q"}=${encodeURIComponent(v.trim())}`);
  };

  async function prepareReport() {
    if (!v.trim()) return;
    setLoading(true);
    setPreview(null);
    try {
      const r = await fetch(`/api/lookup?q=${encodeURIComponent(v.trim())}`).catch(() => null);
      if (r && r.ok) {
        const j = await r.json();
        if (j.summary) {
          setPreview({
            name: j.summary.personaName || t("hero.unknown", "Unknown"),
            avatar: j.summary.avatar || null,
            steamId: j.steamId || v.trim(),
          });
        }
      }
    } catch {
      // ignore
    }
    setLoading(false);
    setTimeout(() => go("/report-now"), 600);
  }

  return (
    <form
      className="cut relative bg-[linear-gradient(135deg,#33507d,#24385a_40%,#428dff)] p-px"
      onSubmit={(e) => {
        e.preventDefault();
        prepareReport();
      }}
    >
      <div className="cut bg-ink-2 p-4 md:p-5">
        <label htmlFor="hero-in" className="eyebrow block">{t("hero.label", "Steam profile URL or SteamID")}</label>
        <div className={showRewardLink ? "mt-2 grid grid-cols-2 gap-2 lg:flex lg:flex-wrap" : "mt-2 flex flex-col gap-2 md:flex-row"}>
          <input
            id="hero-in"
            className="input mono col-span-2 !min-h-[52px] min-w-0 flex-1 !text-base"
            value={v}
            onChange={(e) => setV(e.target.value)}
            placeholder="steamcommunity.com/profiles/7656119…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={200}
            required
          />
          <button type="submit" className="btn btn-primary !min-h-[52px] !px-6 !text-base" disabled={loading}>
            {loading ? t("hero.loading", "Looking up…") : t("hero.prepare", "Prepare report")}
          </button>
          {showRewardLink && <Link className="btn skin-reward-button !min-h-[52px] lg:hidden" href="/supporter#skin-credit" hrefLang="en">{t("homeReward.short", "Skin reward")}</Link>}
          <button type="button" className="btn btn-ghost col-span-2 !min-h-[52px]" onClick={() => go("/steam-profile-checker")}>
            {t("hero.check", "Check player")}
          </button>
        </div>

        {preview && (
          <div className="mt-4 flex items-center gap-3 rounded-lg border border-white/10 bg-black/20 p-3">
            {preview.avatar ? (
              <img src={preview.avatar} alt="" className="h-12 w-12 rounded" />
            ) : (
              <div className="h-12 w-12 rounded bg-white/10" />
            )}
            <div>
              <p className="font-semibold">{preview.name}</p>
              <p className="mono text-xs text-dim">{preview.steamId}</p>
            </div>
          </div>
        )}

        <p className="mt-2.5 text-sm text-dim">{t("hero.note", "Free. No account needed. You submit the report yourself in Steam — we never do it for you.")}</p>
      </div>
    </form>
  );
}
