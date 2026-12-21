"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useT } from "@/i18n/client";
import { localizedPath } from "@/i18n/pages";

/** The one above-the-fold action: paste a profile, start a report (or just check the player). */
export function HeroForm() {
  const router = useRouter();
  const [v, setV] = useState("");
  const t = useT();
  const locale = useLocale();

  const go = (path: string) => {
    if (!v.trim()) return;
    router.push(`${localizedPath(locale, path)}?${path.includes("report") ? "id" : "q"}=${encodeURIComponent(v.trim())}`);
  };

  return (
    <form
      className="cut relative bg-[linear-gradient(135deg,#33507d,#24385a_40%,#428dff)] p-px"
      onSubmit={(e) => {
        e.preventDefault();
        go("/report-now");
      }}
    >
      <div className="cut bg-ink-2 p-4 md:p-5">
        <label htmlFor="hero-in" className="eyebrow block">{t("hero.label", "Steam profile URL or SteamID")}</label>
        <div className="mt-2 flex flex-col gap-2 md:flex-row">
          <input
            id="hero-in"
            className="input mono !min-h-[52px] min-w-0 flex-1 !text-base"
            value={v}
            onChange={(e) => setV(e.target.value)}
            placeholder="steamcommunity.com/profiles/7656119…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={200}
            required
          />
          <button type="submit" className="btn btn-primary !min-h-[52px] !px-6 !text-base">
            {t("hero.prepare", "Prepare draft")}
          </button>
          <button type="button" className="btn btn-ghost !min-h-[52px]" onClick={() => go("/steam-profile-checker")}>
            {t("hero.check", "Check player")}
          </button>
        </div>

        <p className="mt-2.5 text-sm text-dim">{t("hero.note", "Free. No account needed. You submit the report yourself in Steam — we never do it for you.")}</p>
      </div>
    </form>
  );
}
