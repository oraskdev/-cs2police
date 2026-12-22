import { HomeCoverage } from "@/components/HomeCoverage";
import { promoGiveaway } from "@/components/giveaway/GiveawayBar";
import { getT } from "@/i18n/messages";
import Link from "next/link";
import type { Metadata } from "next";
import { organizationLd, websiteLd, faqLd, SITE_NAME, ORIGIN } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { HeroForm } from "@/components/HeroForm";
import { ToolCard } from "@/components/ToolCard";
import { SectionHead } from "@/components/ui";
import { HomeReward } from "@/components/name-rewards/HomeReward";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { visibleTools } from "@/lib/visible-tools";
import { homePlayerCount } from "@/lib/metrics";
import { getGuide } from "@/content/guides";
import { COMMANDS } from "@/content/commands";
import { MAPS } from "@/content/maps";
import { HOME_EN } from "@/i18n/sources/home";
import { guideSource } from "@/i18n/sources";
import { linker, localizedCard, pageContent } from "@/i18n/content";
import { LOCALIZED_GUIDES, localizedPath } from "@/i18n/pages";
import { LOCALE_INFO } from "@/i18n/config";
import { pageLocale, requirePage } from "@/i18n/route";
import { inLanguage, localizedMeta } from "@/lib/i18n-seo";

const PATH = "/";
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = pageLocale((await params).locale, PATH);
  if (!locale) return {};
  const c = pageContent(locale, PATH, HOME_EN);
  const count = new Intl.NumberFormat(LOCALE_INFO[locale].htmlLang).format((await visibleTools()).length);
  const label = getT(locale)("dir.toolCount", "Tools: {n}", { n: count });
  return localizedMeta({ locale, path: PATH, title: c.title, description: `${label}. ${c.description}`, ogTitle: c.ogTitle, absoluteTitle: true });
}

const POPULAR = ["steam-profile-checker", "vac-ban-checker", "steamid-finder", "cs2-crosshair-generator", "cs2-sensitivity-converter", "cs2-console-commands", "status", "cs2-economy-calculator"];

/** Localized home page: same structure and order as the English home (report hero first). Only real figures. */
export default async function LocalizedHome({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requirePage((await params).locale, PATH);
  const c = pageContent(locale, PATH, HOME_EN);
  const L = linker(locale);
  const nf = new Intl.NumberFormat(LOCALE_INFO[locale].htmlLang);
  const [tools, players, giveaway] = await Promise.all([visibleTools(), homePlayerCount().catch(() => null), promoGiveaway()]);
  const t = getT(locale);
  const popular = POPULAR.map((slug) => tools.find((t) => t.slug === slug)).filter((t): t is NonNullable<typeof t> => !!t && t.status === "live");
  const guides = LOCALIZED_GUIDES.flatMap((slug) => {
    const path = `/guides/${slug}`;
    const guide = getGuide(slug);
    const source = guideSource(slug);
    if (!guide || !source || L(path) === path) return [];
    const translated = pageContent(locale, path, source);
    return [{ ...guide, title: translated.title, description: translated.description, summary: translated.summary }];
  });
  const lang = inLanguage(locale);
  return (
    <>
      {/* HERO — reporting stays above the fold */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="grid-bg absolute inset-0" aria-hidden="true" />
        <div className="scanline" aria-hidden="true" />
        <div className="container-x relative grid gap-x-10 gap-y-5 py-10 md:py-16 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,.85fr)] lg:items-center">
          <div>
            <p className="eyebrow rise">{c.eyebrow}</p>
            <h1 className="rise rise-2 mt-3 text-[2.5rem] font-bold leading-[1.02] sm:text-6xl lg:text-[4.4rem]">
              {c.h1a}<br /><span className="text-blue">{c.h1b}</span>
            </h1>
            <p className="rise rise-3 mt-5 max-w-xl text-lg leading-relaxed text-[#cdd8ea]">{c.lead}</p>
            <div className="rise rise-3 mt-6 max-w-2xl"><HeroForm /></div>
          </div>
          <HomeReward locale={locale} />
          <div className="lg:col-start-1">
            <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label={c.popularSearches}>
              <Link className="text-blue-2 underline underline-offset-4" href={L("/report-now")}>{c.links.reportTool}</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/cs2-report-bot" hrefLang="en">{c.links.reportBots}</Link>
              <Link className="text-blue-2 underline underline-offset-4" href={L("/vac-ban-checker")}>{c.links.vac}</Link>
              <Link className="text-blue-2 underline underline-offset-4" href={L("/steam-profile-checker")}>{c.links.profile}</Link>
              <Link className="text-blue-2 underline underline-offset-4" href={L("/guides/how-to-report-a-cheater-in-cs2")}>{c.links.guide}</Link>
              {giveaway && <Link className="text-blue-2 underline underline-offset-4" href={L("/giveaway") + "#enter"}>{t("gw.title", "CS2 giveaway")}</Link>}
            </nav>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-mute">
              {c.bullets.map((t) => (
                <li key={t} className="flex items-center gap-2"><span aria-hidden="true" className="inline-block h-1.5 w-1.5 rotate-45 bg-blue" />{t}</li>
              ))}
            </ul>
            <TranslationNotice locale={locale} path={PATH} />
          </div>
        </div>
      </section>

      <HomeCoverage locale={locale} />

      {/* Real numbers only (the same live sources as the English page). */}
      <section className="border-b border-line bg-ink-2" aria-label={c.figures.label}>
        <div className="container-x grid grid-cols-2 gap-px py-0 md:grid-cols-4">
          {[
            { k: c.figures.players, v: players ? nf.format(players.value) : c.figures.unavailable, s: players ? <time dateTime={players.ts}>Steam Web API · {players.ts.slice(11, 16)} UTC</time> : c.figures.playersMissing, href: "/cs2-player-count" },
            { k: c.figures.tools, v: nf.format(tools.length), s: c.figures.toolsSub, href: L("/tools") },
            { k: c.figures.commands, v: nf.format(COMMANDS.length), s: c.figures.commandsSub, href: "/commands" },
            { k: c.figures.maps, v: nf.format(MAPS.length), s: c.figures.mapsSub, href: "/maps" },
          ].map((x) => (
            <Link key={x.k} href={x.href} className="group px-2 py-5 md:px-4">
              <p className="mono text-2xl font-bold text-silver group-hover:text-blue-2 md:text-3xl">{x.v}</p>
              <p className="mt-1 text-sm font-semibold text-mute">{x.k}</p>
              <p className="text-xs text-dim">{x.s}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="container-x">
        <section className="pt-16" aria-labelledby="popular-h">
          <SectionHead eyebrow={c.popular.eyebrow} title={c.popular.title} lead={c.popular.lead} action={<Link href={L("/tools")} className="btn btn-ghost">{c.popular.all.replace("{n}", nf.format(tools.length))}</Link>} />
          <h2 id="popular-h" className="sr-only">{c.popular.eyebrow}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{popular.map((t) => <ToolCard key={t.slug} {...localizedCard(locale, t)} />)}</div>
        </section>

        <section className="pt-20" aria-labelledby="how-h">
          <SectionHead eyebrow={c.how.eyebrow} title={c.how.title} />
          <h2 id="how-h" className="sr-only">{c.how.eyebrow}</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {c.how.steps.map((s, i) => {
              const n = `0${i + 1}`;
              return (
                <li key={n} className="panel relative overflow-hidden p-6">
                  <span className="mono absolute -end-2 -top-4 text-[5.5rem] font-bold leading-none text-[rgba(66,141,255,.1)]" aria-hidden="true">{n}</span>
                  <p className="eyebrow">{c.how.step.replace("{n}", n)}</p>
                  <h3 className="mt-2 text-xl font-bold">{s.t}</h3>
                  <p className="mt-2 leading-relaxed text-mute">{s.d}</p>
                </li>
              );
            })}
          </ol>
          <p className="mt-5 text-sm text-mute">{c.how.note} <Link className="text-blue-2 underline underline-offset-4" href={L("/report-now")}>{c.how.noteLink}</Link>.</p>
        </section>

        <section className="pt-20" aria-labelledby="mass-h">
          <SectionHead eyebrow={c.mass.eyebrow} title={c.mass.title} lead={c.mass.lead} />
          <h2 id="mass-h" className="sr-only">{c.mass.eyebrow}</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {c.mass.cards.map((x) => (
              <div key={x.t} className="panel p-6">
                <h3 className="text-xl font-bold">{x.t}</h3>
                <p className="mt-2 leading-relaxed text-mute">{x.d}</p>
              </div>
            ))}
          </div>
          <p className="mt-5"><Link href={L("/report-now")} className="btn btn-primary">{c.mass.cta}</Link></p>
        </section>

        {guides.length > 0 && (
          <section className="pt-20" aria-labelledby="guides-h">
            <SectionHead eyebrow={c.guides.eyebrow} title={c.guides.title} action={<Link href="/guides" hrefLang="en" className="btn btn-ghost">{c.guides.all}</Link>} />
            <h2 id="guides-h" className="sr-only">{c.guides.eyebrow}</h2>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {guides.map((g) => (
                <Link key={g.slug} href={L(`/guides/${g.slug}`)} className="panel panel-hover p-5">
                  <span className="display block text-lg font-semibold">{g.title}</span>
                  <span className="mt-1 block text-sm text-mute">{g.description}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="pt-20" aria-labelledby="faq-h">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="eyebrow">{c.faqHead.eyebrow}</p>
              <h2 id="faq-h" className="mt-2 text-2xl font-bold md:text-3xl">{c.faqHead.title}</h2>
              <p className="mt-3 text-mute">{c.faqHead.lead}</p>
            </div>
            <div>
              {c.faq.map((f) => (
                <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>
              ))}
            </div>
          </div>
        </section>
      </div>

      <JsonLd data={organizationLd()} />
      <JsonLd data={{ ...websiteLd(), url: `${ORIGIN}${localizedPath(locale, "/")}`, name: SITE_NAME, inLanguage: lang }} />
      <JsonLd data={{ ...faqLd(c.faq), inLanguage: lang }} />
    </>
  );
}
