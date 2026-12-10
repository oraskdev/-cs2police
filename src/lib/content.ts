import { marked } from "marked";
import sanitizeHtml from "sanitize-html";
import { db } from "./db";

/** Markdown → sanitised HTML. Raw HTML in source is stripped; external links get rel attributes. */
export function renderMarkdown(md: string): string {
  const html = marked.parse(md, { async: false, gfm: true }) as string;
  return sanitizeHtml(html, {
    allowedTags: ["h2", "h3", "h4", "p", "ul", "ol", "li", "strong", "em", "code", "pre", "blockquote", "a", "table", "thead", "tbody", "tr", "th", "td", "hr", "br", "del"],
    allowedAttributes: { a: ["href", "rel", "target"], th: ["scope"], code: ["class"] },
    allowedSchemes: ["https", "http", "mailto"],
    transformTags: {
      a: (tag, attribs) => {
        const href = attribs.href ?? "";
        const external = /^https?:\/\//i.test(href) && !href.startsWith("https://cs2police.com");
        const out: Record<string, string> = external ? { href, rel: "noopener nofollow", target: "_blank" } : { href };
        return { tagName: "a", attribs: out };
      },
    },
  });
}

export function wordCount(text: string): number {
  return text.replace(/[#*`>\-|]/g, " ").split(/\s+/).filter(Boolean).length;
}

export async function publishedNews(limit = 20, skip = 0) {
  try {
    return await db.contentItem.findMany({ where: { type: "NEWS", status: "PUBLISHED", locale: "en" }, orderBy: [{ publishedAt: "desc" }, { slug: "asc" }], take: limit, skip });
  } catch {
    return [];
  }
}

export async function getNews(slug: string) {
  try {
    return await db.contentItem.findFirst({ where: { type: "NEWS", slug, locale: "en", status: "PUBLISHED" } });
  } catch {
    return null;
  }
}
