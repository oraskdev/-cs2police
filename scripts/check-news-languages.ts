/** Read-only production check. Run after the translation queue drains. */
import { readFile, readdir } from "node:fs/promises";
import { strict as assert } from "node:assert";
import { LOCALES, LOCALE_INFO } from "../src/i18n/config";
import { localizedPath } from "../src/i18n/pages";
import { NEWS_AUTHOR, newsImage } from "../src/lib/news-media";

const origin = "https://cs2police.com";
const day = process.argv[2] ?? new Date().toISOString().slice(0, 10);
const requireReview = process.argv.includes("--require-reviewed");
async function get(path: string) {
  const response = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  if (requireReview) assert(!/noindex|\bnone\b/i.test(response.headers.get("x-robots-tag") ?? ""), "robots header");
  return response.text();
}
async function main() {
  assert(/^\d{4}-\d{2}-\d{2}$/.test(day));
  const files = (await readdir("content/news")).filter(file => file.slice(0, 10) === day && /^-supplement-[1-9]\d*\.json$/.test(file.slice(10)));
  const stories: { slug: string; title: string; description: string; body: string; sourceUrl: string }[] =
    (await Promise.all([day + ".json", ...files].map(async file => JSON.parse(await readFile("content/news/" + file, "utf8"))))).flat();
  const queue = [...LOCALES];
  let passed = 0, approved = 0;
  const listed = new Set<string>();
  if (requireReview) {
    const index = await get("/sitemap.xml");
    const sections = [...index.matchAll(/<loc>https:\/\/cs2police\.com(\/sitemaps\/languages(?:-\d+)?\.xml)<\/loc>/g)];
    assert(sections.length, "missing languages sitemap");
    for (const [, section] of sections) {
      for (const [, url] of (await get(section)).matchAll(/<loc>([^<]+)<\/loc>/g)) {
        assert(!listed.has(url), "duplicate sitemap URL " + url);
        listed.add(url);
      }
    }
  }
  const failures: string[] = [];
  async function worker() {
    for (let l = queue.shift(); l; l = queue.shift()) {
      const locale = l;
      const archive = await get(localizedPath(locale, "/news")).catch(() => "");
      for (const story of stories) {
        const original = "/news/" + story.slug;
        const path = localizedPath(locale, original);
        try {
          const card = archive.match(new RegExp('<a [^>]*href="' + path + '"[^>]*>[\\s\\S]*?</a>', "g"))?.find(a => a.includes("<h2"));
          assert(card && card.includes(NEWS_AUTHOR) && card.includes(newsImage(story.slug, true)), "archive card");
          const html = await get(path);
          const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? "";
          const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
            .map(m => JSON.parse(m[1])).find(i => i["@type"] === "NewsArticle");
          assert(ld?.inLanguage === LOCALE_INFO[locale].htmlLang && ld.mainEntityOfPage === origin + path, "language or schema");
          assert(ld.author.name === NEWS_AUTHOR && ld.datePublished.endsWith("Z") && article.includes(ld.datePublished) && card.includes(ld.datePublished), "author or UTC time");
          assert(html.includes('rel="canonical" href="' + origin + path + '"') && article.includes(newsImage(story.slug)), "canonical or cover");
          assert(article.includes('href="' + story.sourceUrl.replaceAll("&", "&amp;") + '"'), "source");
          const body = article.split('class="prose-cs')[1]?.split("</div>")[0] ?? "";
          assert(body.replace(/<[^>]*>/g, "").length > story.body.length * 0.16, "short or missing body");
          if (locale !== "en") {
            assert(ld.headline !== story.title && ld.description !== story.description, "English fallback");
            const reviewed = !article.includes('data-translation="machine"') || article.includes('data-editorial-review="approved"');
            const blocked = /name="(?:robots|googlebot)" content="[^"]*(?:noindex|\bnone\b)/i.test(html);
            assert(reviewed !== blocked, "review policy");
            if (requireReview) assert(reviewed && listed.has(origin + path), "pending review or absent from sitemap");
            if (reviewed) approved++;
          }
          if (requireReview) {
            const alternatives = [...html.matchAll(/<link [^>]+hreflang="[^"]+"[^>]*>/gi)].map(([tag]) =>
              [tag.match(/hreflang="([^"]+)"/i)?.[1], tag.match(/href="([^"]+)"/)?.[1]] as const);
            const cluster = new Map(alternatives);
            assert(cluster.get("x-default") === origin + original, "missing default");
            for (const lang of LOCALES) {
              assert(cluster.get(LOCALE_INFO[lang].hreflang) === origin + localizedPath(lang, original), "missing hreflang " + lang);
            }
          }
          for (const lang of LOCALES) assert(article.includes('href="' + localizedPath(lang, original) + '"'), "missing switch link " + lang);
          passed++;
        } catch (e) { failures.push(path + " " + (e instanceof Error ? e.message : "unavailable")); }
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  console.log({ day, articles: stories.length, languages: LOCALES.length, passed, approved, missing: failures.length });
  if (failures.length) { console.error(failures.join("\n")); process.exitCode = 1; }
}
void main();
