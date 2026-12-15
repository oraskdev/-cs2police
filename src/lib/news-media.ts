import type { Metadata } from "next";
import type { ContentItem } from "@prisma/client";
import { abs, articleLd } from "./seo";
import { evidence } from "./fair-play";
import archive from "@/generated/news-archive.json";

export type Story = Pick<ContentItem, "slug" | "title" | "description" | "publishedAt" | "createdAt" | "updatedAt" | "category">;
export const NEWS_AUTHOR = "CS2Police Team";
const archived = new Set(archive);
export function newsImage(slug: string, small = false) {
  const source = evidence(slug);
  if (source) return "/news-evidence/" + source.image + ".png";
  if (archived.has(slug)) return `/news-images/${small ? "thumb/" : ""}${slug}.webp`;
  return `/news-art/${encodeURIComponent(slug)}.webp${small ? "?thumb=1" : ""}`;
}

export function storyDates(n: Story) {
  const pub = n.publishedAt ?? n.createdAt;
  return { published: pub.toISOString(), modified: (n.updatedAt > pub ? n.updatedAt : pub).toISOString() };
}

export function newsMeta(base: Metadata, n: Story): Metadata {
  const { published, modified } = storyDates(n);
  const url = abs(newsImage(n.slug));
  const source = evidence(n.slug);
  const [width, height] = !source ? [1280, 720] : source.image === "de" ? [944, 668] : [1180, 780];
  return {
    ...base, authors: [{ name: NEWS_AUTHOR, url: abs("/about") }],
    openGraph: {
      ...base.openGraph, type: "article", publishedTime: published, modifiedTime: modified,
      authors: [abs("/about")], images: [{ url, width, height, alt: n.title }],
    },
    twitter: { ...base.twitter, card: "summary_large_image", images: [url] },
  };
}

export function newsLd(n: Story, path: string, language = "en") {
  const base = articleLd({ title: n.title, description: n.description, path, ...storyDates(n), news: true });
  return {
    ...base, headline: n.title, inLanguage: language,
    author: { "@type": "Organization", name: NEWS_AUTHOR, url: abs("/about") },
    publisher: { ...base.publisher, logo: { "@type": "ImageObject", url: abs("/brand/icon-512.png") } },
    image: [abs(newsImage(n.slug))],
  };
}
