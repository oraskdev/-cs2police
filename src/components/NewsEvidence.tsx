import Image from "next/image";
import Link from "next/link";
import { evidence } from "@/lib/fair-play";

const captions: Record<string, [string, string, string]> = {
  en: ["Screenshot published by", "Public prices and disclosure, rendered offline from the website", "Related analysis"],
  de: ["Screenshot von", "Preise und Hinweis aus der offline gerenderten Website", "Weitere Analyse"],
  es: ["Captura publicada por", "Precios y aviso de la web reproducidos sin conexión", "Análisis relacionado"],
  pt: ["Captura publicada por", "Preços e aviso do site renderizados offline", "Análise relacionada"],
  tr: ["Ekran görüntüsünün kaynağı", "Sitedeki fiyat ve uyarının çevrimdışı görünümü", "İlgili analiz"],
  fr: ["Capture publiée par", "Prix et avertissement du site reproduits hors ligne", "Analyse associée"],
  pl: ["Zrzut ekranu ze strony", "Ceny i informacja ze strony odtworzone offline", "Powiązana analiza"],
  ru: ["Источник снимка экрана", "Цены и примечание с сайта, воспроизведённые офлайн", "Связанный материал"],
  he: ["מקור צילום המסך", "המחירים וההבהרה מתוך האתר בתצוגה לא מקוונת", "ניתוח נוסף"],
  sv: ["Skärmbild från", "Priser och information från webbplatsen återgivna offline", "Relaterad analys"],
};

export function screenshotCredit(language: string) {
  return (captions[language.split("-")[0]] ?? captions.en)[0];
}

export function NewsEvidence({ slug, locale = "en" }: { slug: string; locale?: string }) {
  const page = evidence(slug);
  if (!page) return null;
  const [, label, related] = captions[locale] ?? captions.en;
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
