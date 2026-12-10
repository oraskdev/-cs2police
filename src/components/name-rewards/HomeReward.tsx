import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { getT } from "@/i18n/messages";

export function HomeReward({ locale = "en" }: { locale?: Locale }) {
  const t = getT(locale);
  return <section aria-labelledby="home-reward-title" className="panel relative border-blue/40 bg-ink-2 p-5 sm:p-7 lg:col-start-2 lg:row-span-2 lg:row-start-1">
    <h2 id="home-reward-title" className="text-2xl font-bold leading-tight text-silver sm:text-3xl">{t("homeReward.title", "Earn a CS2 skin with your Steam name")}</h2>
    <p className="mt-3 leading-relaxed text-mute">{t("homeReward.terms", "Keep CS2Police.com in your Steam name to earn $0.01 in skin credit per verified hour. Redeem $1.68 after 168 hours. One reward per Steam account.")}</p>
    <Link className="btn btn-primary mt-5" href="/supporter#skin-credit" hrefLang="en">{t("homeReward.link", "View reward details")}{locale !== "en" && " (EN)"}</Link>
  </section>;
}
