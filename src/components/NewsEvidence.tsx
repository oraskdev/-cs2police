import Image from "next/image";
import Link from "next/link";
import { isLocale, type Locale } from "@/i18n/config";
import { evidence } from "@/lib/fair-play";

const captions: Record<Locale, [string, string, string]> = {
  en: ["Screenshot published by", "Public prices and disclosure, rendered offline from the website", "Related analysis"],
  de: ["Screenshot von", "Preise und Hinweis aus der offline gerenderten Website", "Weitere Analyse"],
  es: ["Captura publicada por", "Precios y aviso de la web reproducidos sin conexión", "Análisis relacionado"],
  pt: ["Captura publicada por", "Preços e aviso do site renderizados offline", "Análise relacionada"],
  tr: ["Ekran görüntüsünün kaynağı", "Sitedeki fiyat ve uyarının çevrimdışı görünümü", "İlgili analiz"],
  fr: ["Capture publiée par", "Prix et avertissement du site reproduits hors ligne", "Analyse associée"],
  pl: ["Zrzut ekranu ze strony", "Ceny i informacja ze strony odtworzone offline", "Powiązana analiza"],
  ru: ["Источник снимка экрана", "Цены и примечание с сайта, воспроизведённые офлайн", "Связанный материал"],
  he: ["מקור צילום המסך", "המחירים וההבהרה מתוך האתר בתצוגה לא מקוונת", "ניתוח נוסף"],
  ar: ["مصدر لقطة الشاشة", "الأسعار والتنويه كما ظهرا في نسخة من الموقع عُرضت دون اتصال", "تحليل ذو صلة"],
  bg: ["Източник на снимката", "Цени и уточнение от сайта, показани офлайн", "Свързан анализ"],
  cs: ["Zdroj snímku obrazovky", "Ceny a upozornění z webu zobrazené offline", "Související analýza"],
  da: ["Skærmbillede fra", "Priser og oplysninger fra hjemmesiden gengivet offline", "Relateret analyse"],
  el: ["Πηγή στιγμιότυπου", "Τιμές και διευκρίνιση από τον ιστότοπο σε προβολή εκτός σύνδεσης", "Σχετική ανάλυση"],
  fi: ["Kuvakaappauksen lähde", "Sivuston hinnat ja huomautus esitettynä ilman verkkoyhteyttä", "Aiheeseen liittyvä analyysi"],
  hu: ["A képernyőkép forrása", "Az oldal árai és tájékoztatója offline nézetben", "Kapcsolódó elemzés"],
  it: ["Fonte della schermata", "Prezzi e avvertenza del sito riprodotti offline", "Analisi correlata"],
  nl: ["Schermafbeelding van", "Prijzen en toelichting van de website, offline weergegeven", "Gerelateerde analyse"],
  ro: ["Sursa capturii de ecran", "Prețurile și precizarea de pe site, redate offline", "Analiză similară"],
  uk: ["Джерело знімка екрана", "Ціни та примітка із сайту, відтворені офлайн", "Аналіз на схожу тему"],
  zh: ["截图来源", "网站公开价格与声明的离线呈现", "相关分析"],
  sv: ["Skärmbild från", "Priser och information från webbplatsen återgivna offline", "Relaterad analys"],
};

export function screenshotCredit(language: string) {
  const code = language.split("-")[0];
  return captions[isLocale(code) ? code : "en"][0];
}

export function NewsEvidence({ slug, locale = "en" }: { slug: string; locale?: Locale }) {
  const page = evidence(slug);
  if (!page) return null;
  const [, label, related] = captions[locale];
  const de = page.image === "de";
  return <aside className="my-8 rounded-xl border border-line p-4">
    <strong dir="ltr" className="text-sm text-blue-2">#{page.domain.replace(".", "")} · {page.domain}</strong>
    <figure className="mb-5">
      <figcaption className="my-3 text-sm text-mute">{label} · <time dateTime="2026-12-15">2026-12-15</time></figcaption>
      <Image unoptimized loading="lazy" src={"/news-evidence/" + page.pricing + ".png"} alt={de ? "USD 2.99 / 7d" : "USD 2.49 / 7d"} width={840} height={de ? 332 : 404} className="w-full max-w-sm rounded-lg" />
      <Image unoptimized loading="lazy" src={"/news-evidence/" + page.note + ".png"} alt={label} width={de ? 1100 : 1240} height={de ? 330 : 192} className="mt-3 w-full rounded-lg" />
    </figure>
    <Link href={(locale === "en" ? "" : "/" + locale) + "/news/" + page.related} className="text-blue-2 underline">{related} · <bdi>{page.tag}</bdi></Link>
  </aside>;
}
