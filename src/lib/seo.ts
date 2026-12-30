import { misleadingReporting } from "./reporting-copy";
import type { Metadata } from "next";
import { env } from "./env";
import { hiddenFromGoogle, withoutGoogle } from "./google-focus";
import seoOverrides from "@/generated/seo-overrides.json";

/** Reviewed title/description changes from /admin/seo/changes, exported at build time (scripts/seo-overrides-export.ts). */
const OVERRIDES = seoOverrides as Record<string, { title: string; description: string } | undefined>;

export const SITE_NAME = "CS2Police";
export const TAGLINE = "Play Fair. Fight Cheaters.";
export const ORIGIN = env.origin;

export function abs(path: string): string {
  return `${ORIGIN}${path === "/" ? "" : path}` || ORIGIN;
}

type PageSeo = { title: string; description: string; path: string; noindex?: boolean; type?: "website" | "article"; publishedTime?: string; modifiedTime?: string; ogTitle?: string; absoluteTitle?: boolean };

/** Keep identifying names intact. Prefer the most informative suffix that fits. */
export function detailTitle(name: string, ...suffixes: string[]): string {
  return suffixes.map((suffix) => name + suffix).find((title) => title.length <= 65) ?? name;
}

/** Uniform metadata: self-referencing canonical, OG/Twitter cards with a unique generated preview image. */
export function pageMeta(input: PageSeo): Metadata {
  const o = input.noindex ? undefined : OVERRIDES[input.path];
  const p: PageSeo = o && !misleadingReporting.test(o.title + " " + o.description) ? { ...input, title: o.title, description: o.description, absoluteTitle: true } : input;
  const url = abs(p.path);
  const og = `${ORIGIN}/og?title=${encodeURIComponent(p.ogTitle ?? p.title)}`;
  const meta: Metadata = {
    title: p.absoluteTitle || p.title.length + SITE_NAME.length + 3 > 65 ? { absolute: p.title } : p.title,
    description: p.description,
    alternates: { canonical: url, languages: { en: url, "x-default": url } },
    robots: p.noindex ? { index: false, follow: false, nocache: true } : { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    openGraph: {
      title: p.title,
      description: p.description,
      url,
      siteName: SITE_NAME,
      type: p.type ?? "website",
      locale: "en_US",
      images: [{ url: og, width: 1200, height: 630, alt: p.title }],
      ...(p.publishedTime ? { publishedTime: p.publishedTime } : {}),
      ...(p.modifiedTime ? { modifiedTime: p.modifiedTime } : {}),
    },
    twitter: { card: "summary_large_image", title: p.title, description: p.description, images: [og] },
  };
  return hiddenFromGoogle(p.path) ? withoutGoogle(meta) : meta;
}

export const PRIVATE_META: Metadata = { robots: { index: false, follow: false, nocache: true } };

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })),
  };
}

export function faqLd(faq: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: ORIGIN,
    logo: `${ORIGIN}/brand/mark.svg`,
    slogan: TAGLINE,
    description: "Independent community utility platform for Counter-Strike 2 players. Not affiliated with Valve, Steam or any law-enforcement body.",
  };
}

export function websiteLd() {
  return { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: ORIGIN, inLanguage: "en" };
}

export function softwareLd(t: { name: string; description: string; path: string; updated: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: t.name,
    description: t.description,
    url: abs(t.path),
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any (web browser)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    dateModified: t.updated,
    publisher: { "@type": "Organization", name: SITE_NAME, url: ORIGIN },
  };
}

export function articleLd(a: { title: string; description: string; path: string; published: string; modified: string; news?: boolean }) {
  return {
    "@context": "https://schema.org",
    "@type": a.news ? "NewsArticle" : "Article",
    headline: a.title.slice(0, 110),
    description: a.description,
    mainEntityOfPage: abs(a.path),
    datePublished: a.published,
    dateModified: a.modified,
    author: { "@type": "Organization", name: SITE_NAME, url: ORIGIN },
    publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: `${ORIGIN}/brand/mark.svg` } },
    image: [`${ORIGIN}/og?title=${encodeURIComponent(a.title)}`],
  };
}

export function JsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
