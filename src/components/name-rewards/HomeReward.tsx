import { localizedPath } from "@/i18n/pages";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { getT } from "@/i18n/messages";

export function HomeReward({ locale = "en" }: { locale?: Locale }) {
  const t = getT(locale);
  return <section aria-labelledby="home-reward-title" className="panel skin-reward-panel relative p-5 sm:p-7 lg:col-start-2 lg:row-span-2 lg:row-start-1">
    <svg aria-hidden="true" className="mb-3 h-8 w-8 text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 9l4-5h10l4 5-9 12zM3 9h18M8 9l4 12 4-12M8 9l4-5 4 5" /></svg>
    <h2 id="home-reward-title" className="text-2xl font-bold leading-tight text-silver sm:text-3xl">{t("homeReward.title", "Earn a CS2 skin with your Steam name")}</h2>
    <p className="mt-3 leading-relaxed text-mute">{t("homeReward.terms", "Keep CS2Police.com in your Steam name to earn $0.01 in skin credit per verified hour. Redeem $1.68 after 168 hours. One reward per Steam account.")}</p>
    <Link className="btn btn-primary mt-5" href="/supporter#skin-credit" hrefLang="en">{t("homeReward.link", "View reward details")}{locale !== "en" && " (EN)"}</Link>
    <Link className="mt-4 block w-fit text-sm font-semibold text-amber-200 underline underline-offset-4" href={localizedPath(locale, "/passive-income-with-cs2police")}>{t("workshop.Skin credit estimator", "Skin credit estimator")}</Link>
  </section>;
}
