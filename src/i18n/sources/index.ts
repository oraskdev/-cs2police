/**
 * English source text for every localized page: the exact shape a translation in src/i18n/content/<locale>.json
 * must follow under that page's English path. Used by the pages (merge), the admin coverage view and
 * scripts/i18n-check.ts.
 *
 * Tool and department pages translate the answer-first content (name, title, description, H1, summary, steps).
 * Their long methodology sections stay in English and are linked, not machine-translated wholesale.
 */
import catalogEn from "../catalog/en.json";
import december10 from "../../../content/news/2026-12-10.json";
import december11 from "../../../content/news/2026-12-11.json";
import december12 from "../../../content/news/2026-12-12.json";
import december13 from "../../../content/news/2026-12-13.json";
import december14 from "../../../content/news/2026-12-14.json";
import december15 from "../../../content/news/2026-12-15.json";
import december16 from "../../../content/news/2026-12-16.json";
import december17 from "../../../content/news/2026-12-17.json";
import december18 from "../../../content/news/2026-12-18.json";
import december19 from "../../../content/news/2026-12-19.json";
import december21 from "../../../content/news/2026-12-21.json";
import december22 from "../../../content/news/2026-12-22.json";
import december23 from "../../../content/news/2026-12-23.json";
import december24 from "../../../content/news/2026-12-24.json";
import december25 from "../../../content/news/2026-12-25.json";
import december26 from "../../../content/news/2026-12-26.json";
import december27 from "../../../content/news/2026-12-27.json";
import december28 from "../../../content/news/2026-12-28.json";
import december29 from "../../../content/news/2026-12-29.json";
import december30 from "../../../content/news/2026-12-30.json";
import december31 from "../../../content/news/2026-12-31.json";
import january02 from "../../../content/news/2027-01-02.json";
import january01 from "../../../content/news/2027-01-01.json";
import december20 from "../../../content/news/2026-12-20.json";
import fairPlay from "../../../content/news/2026-12-15-fair-play.json";
import vacInventories from "../../../content/news/2026-12-11-vac-inventories.json";
import { getTool } from "@/tools/registry";
import { getDepartment } from "@/tools/departments";
import { getGuide } from "@/content/guides";
import { DEPARTMENT_SLUGS } from "@/tools/types";
import { LOCALIZED_GUIDES, LOCALIZED_TOOLS } from "../pages";
import { HOME_EN, REPORT_EN, TOOLS_EN } from "./home";

export type ToolSource = { name: string; title: string; description: string; h1: string; blurb: string; summary: string; howTo: string[] };
export type DepartmentSource = { name: string; tagline: string; title: string; description: string; h1: string; intro: string };
export type GuideSource = { title: string; description: string; summary: string; sections: { heading: string; body: string }[]; faq: { q: string; a: string }[] };

export function toolSource(slug: string): ToolSource | null {
  const t = getTool(slug);
  if (!t) return null;
  return { name: t.name, title: t.title, description: t.description, h1: t.h1, blurb: t.blurb, summary: t.summary, howTo: t.howTo };
}

export function departmentSource(slug: string): DepartmentSource | null {
  const d = getDepartment(slug);
  if (!d) return null;
  return { name: d.name, tagline: d.tagline, title: d.title, description: d.description, h1: d.h1, intro: d.intro };
}

/** Sections of the English guide that the localized version carries (the rest is linked in English). */
export const GUIDE_SECTIONS = ["CS2 reporting: the short version", "Method 1: report in-game from the scoreboard", "Method 2: report from the Steam profile", "What happens after you report", "Things not to do", "Community and third-party servers"];

export function guideSource(slug: string): GuideSource | null {
  const g = getGuide(slug);
  if (!g) return null;
  const parts = g.body.split(/^## /m).slice(1).map((chunk) => {
    const nl = chunk.indexOf("\n");
    return { heading: chunk.slice(0, nl).trim(), body: chunk.slice(nl + 1).trim() };
  });
  return { title: g.title, description: g.description, summary: g.summary, sections: slug === "how-to-report-a-cheater-in-cs2" ? parts.filter((p) => GUIDE_SECTIONS.includes(p.heading)) : parts, faq: g.faq ?? [] };
}

export const NEWS_INDEX = {
  title: "CS2 news and explainers",
  description: "Read tournament coverage and practical explainers about Counter-Strike 2 updates. Each article links to its original source.",
  source: "Original source",
  explainer: "Explainer",
  published: "Published",
  empty: "There are no published articles in this language yet.",
};
const newsEditions = [...december10, ...december11, ...december12, ...december13, ...december14, ...december15, ...december16, ...december17, ...december18, ...december19, ...december20, ...december21, ...december22, ...december23, ...december24, ...december25, ...december26, ...december27, ...december28, ...december29, ...december30, ...december31, ...january01, ...january02, ...fairPlay, ...vacInventories];

export function newsSource(slug: string) {
  const item = newsEditions.find((article) => article.slug === slug);
  if (!item) return null;
  return { title: item.title, description: item.description, body: item.body };
}

/** English source for a localized page path (null if the path is not a localized page). */
import { predictionText } from "../predictions";
export function englishSource(path: string): unknown {
  if (path === "/") return HOME_EN;
  if (path === "/report-now") return REPORT_EN;
  if (path === "/cs2-predictions") return predictionText.en;
  if (path === "/giveaway") return { title: "CS2 giveaway", description: "Enter the free CS2Police prize draw with your Steam account. Check the prizes, eligibility and closing time before entering." };
  if (path === "/skins") return { title: catalogEn.skinTitle, description: catalogEn.skinIntro };
  if (path === "/stickers") return { title: catalogEn.stickerTitle, description: catalogEn.stickerIntro };
  if (path === "/news") return NEWS_INDEX;
  if (path.startsWith("/news/")) return newsSource(path.slice(6));
  if (path === "/tools") return TOOLS_EN;
  const dept = /^\/tools\/([a-z-]+)$/.exec(path)?.[1];
  if (dept && (DEPARTMENT_SLUGS as readonly string[]).includes(dept)) return departmentSource(dept);
  const guide = /^\/guides\/([a-z0-9-]+)$/.exec(path)?.[1];
  if (guide && (LOCALIZED_GUIDES as readonly string[]).includes(guide)) return guideSource(guide);
  const tool = path.slice(1);
  if ((LOCALIZED_TOOLS as readonly string[]).includes(tool)) return toolSource(tool);
  return null;
}
