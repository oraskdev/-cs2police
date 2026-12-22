import { evidence } from "@/lib/fair-play";
import { screenshotCredit } from "./NewsEvidence";
import Link from "next/link";
import Image from "next/image";
import { newsImage, NEWS_AUTHOR, type Story } from "@/lib/news-media";

const illustrationLabel: Record<string, string> = {
  en: "AI illustration", es: "Ilustración con IA", pt: "Ilustração com IA", ru: "Иллюстрация ИИ",
  de: "KI-Illustration", fr: "Illustration par IA", tr: "Yapay zekâ görseli", pl: "Ilustracja AI",
  uk: "Ілюстрація ШІ", zh: "AI 生成插图", he: "איור שנוצר בבינה מלאכותית", ar: "رسم بالذكاء الاصطناعي",
  bg: "Илюстрация с ИИ", fi: "Tekoälykuva", el: "Εικόνα με ΤΝ", sv: "AI-illustration",
  it: "Illustrazione IA", nl: "AI-illustratie", cs: "Ilustrace AI", ro: "Ilustrație AI",
  da: "AI-illustration", hu: "MI-illusztráció",
};

export function Stamp({ date, lang }: { date: Date; lang: string }) {
  const text = date.toLocaleString(lang, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC", hourCycle: "h23" });
  return <time dateTime={date.toISOString()} dir="auto">{text} UTC</time>;
}

export function NewsHeader({ item, lang = "en", label = "Published" }: { item: Story; lang?: string; label?: string }) {
  const source = evidence(item.slug);
  const published = item.publishedAt ?? item.createdAt;
  return <>
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
      <Link href="/about" rel="author" className="font-semibold text-blue-2 hover:underline">{NEWS_AUTHOR}</Link>
      <span>{label} <Stamp date={published} lang={lang} /></span>
      {lang === "en" && +item.updatedAt - +published >= 60000 && <span>Updated <Stamp date={item.updatedAt} lang={lang} /></span>}
    </div>
    {source ? <figure className="mt-5 overflow-hidden rounded-xl border border-line">
      <div className="relative">
        <Image unoptimized loading="eager" fetchPriority="high" src={newsImage(item.slug)} alt={screenshotCredit(lang) + " " + source.domain}
          width={source.image === "de" ? 944 : 1180} height={source.image === "de" ? 668 : 780}
          className="h-auto w-full" />
        <Image unoptimized src="/brand/mark.svg" alt="" width={36} height={36} className="absolute bottom-3 right-3 rounded-lg bg-black/80 p-1" />
      </div>
      <figcaption className="p-3 text-sm text-mute">{screenshotCredit(lang)} <bdi>{source.domain}</bdi> · 2026-12-15</figcaption>
    </figure> : <figure className="relative mt-5 overflow-hidden rounded-xl border border-line">
      <Image unoptimized loading="eager" fetchPriority="high" width={1280} height={720} src={newsImage(item.slug)} alt="" className="h-auto w-full" />
      <figcaption className="absolute bottom-[4%] left-[2%] rounded bg-black/75 px-2 py-1 text-xs text-white">{illustrationLabel[lang.split("-")[0]] ?? illustrationLabel.en}</figcaption>
    </figure>}
  </>;
}

export function NewsCard({ item, href, lang = "en", sharedByline = false }: { item: Story; href: string; lang?: string; sharedByline?: boolean }) {
  const category = item.category === "explainer" ? "Explainer" : item.category === "analysis" ? "Analysis"
    : item.category === "tournament-news" ? "Esports" : item.category === "patch-notes" ? "Patch notes" : "News";
  return <Link href={href} prefetch={false} className="panel panel-hover flex h-full min-w-0 flex-col overflow-hidden">
    <Image unoptimized loading="lazy" src={newsImage(item.slug, true)} alt="" width={480} height={270} className="aspect-video w-full object-cover object-top" />
    <div className="flex grow flex-col p-5">
      {lang === "en" && category && <span className="eyebrow mb-2">{category}</span>}
      <h2 className="display text-lg font-semibold leading-snug">{item.title}</h2>
      <p className="mt-2 grow text-sm text-mute">{item.description}</p>
      {!sharedByline && <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line pt-3 text-xs text-mute">
        <span className="font-semibold text-blue-2">{NEWS_AUTHOR}</span>
        <Stamp date={item.publishedAt ?? item.createdAt} lang={lang} />
      </div>}
    </div>
  </Link>;
}
