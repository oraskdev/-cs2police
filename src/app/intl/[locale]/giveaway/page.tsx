import { localizedPath } from "@/i18n/pages";
import { DrawCalendar } from "@/components/giveaway/DrawCalendar";
import { drawQuery } from "@/lib/giveaway-calendar";
import { notFound } from "next/navigation";
type DrawParams = { searchParams: Promise<{ draw?: string | string[] }> };
import Link from "next/link";
import { LOCALE_INFO } from "@/i18n/config";
import { getT } from "@/i18n/messages";
import { requirePage } from "@/i18n/route";
import { localizedMeta } from "@/lib/i18n-seo";
import { publicGiveaway } from "@/lib/giveaway";
import { EntryPanel } from "@/components/giveaway/EntryPanel";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";

const path = "/giveaway";
type Props = { params: Promise<{ locale: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props) {
  const locale = requirePage((await params).locale, path);
  const t = getT(locale);
  return localizedMeta({ locale, path, title: t("gw.title", "CS2 giveaway"), description: t("gw.intro", "Enter the free CS2Police prize draw with your Steam account. Check the prizes, eligibility and closing time before entering.") });
}

export default async function Giveaway({ params, searchParams }: Props & DrawParams) {
  const locale = requirePage((await params).locale, path);
  const t = getT(locale);
  const { draw } = await searchParams;
  if (Array.isArray(draw)) notFound();
  const g = await publicGiveaway(draw);
  if (draw !== undefined && !g) notFound();
  const currentTitle = g?.title === "Christmas Giveaway: win 5 knives + 5 pairs of gloves";
  const currentPrize = g?.prizeText === "5 CS2 knives and 5 pairs of CS2 gloves: 10 prizes, one per winner. The first 5 winners drawn each receive a knife and the next 5 each receive a pair of gloves. The exact items are chosen by CS2Police and announced together with the winners.";
  return <div className="container-x py-8">
    <h1 className="text-4xl font-bold">{currentTitle ? t("gw.current", "Christmas giveaway: five CS2 knives and five pairs of gloves") : t("gw.title", "CS2 giveaway")}</h1>
    {g ? <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        {!currentTitle && <p lang="en">{g.title}</p>}
        <p lang={currentPrize ? undefined : "en"}>{currentPrize ? t("gw.prizeDetail", "Ten winners each receive one prize. The first five drawn receive a knife and the next five receive a pair of gloves. The organisers announce the exact items with the winners.") : g.prizeText}</p>
        <DrawCalendar slug={g.slug} path={localizedPath(locale, path)} />
        <dl className="panel space-y-2 p-4">
          <div><dt>{t("gw.deadline", "Entries close")}</dt><dd><time dateTime={g.endsAt}>{new Intl.DateTimeFormat(LOCALE_INFO[locale].htmlLang, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(new Date(g.endsAt))} UTC</time></dd></div>
          {g.participationMilestone > 0 && <div><dt>{t("gw.participation", "Reported participation")}</dt><dd><bdi dir="ltr">{g.participationMilestone.toLocaleString(locale)}+</bdi></dd>{g.slug === "christmas-gloves" && <dd className="text-xs text-dim">{t("gw.channels", "Website and social channels")}</dd>}</div>}
        </dl>
        <p>{t("gw.summary", "One entry per person and Steam account. You must meet the age and local eligibility requirements in the official rules. No purchase is necessary.")}</p>
        <Link href={"/giveaway/rules" + drawQuery(g.slug)} hrefLang="en" className="text-blue-2 underline">{t("gw.rulesEnglish", "Official rules (English)")}</Link>
      </div>

      <EntryPanel key={g.id} slug={g.slug} open={g.open} endsAt={g.endsAt} status={g.status} notStarted={g.status === "LIVE" && Date.parse(g.startsAt) > Date.now()} bonusNameTag={g.bonusNameTag} bonusTickets={g.bonusTickets} />
    </div> : <p className="mt-4">{t("gw.noDraw", "There is no giveaway open right now.")}</p>}
    <p className="mt-4"><Link href="/supporter" hrefLang="en" className="text-blue-2 underline">{t("supporter.nav", "Steam name perks")} (EN)</Link></p>
    <TranslationNotice locale={locale} path={path} />
  </div>;
}
