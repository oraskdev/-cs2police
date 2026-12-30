/**
 * Release-blocking SEO crawl. Usage: tsx scripts/seo-crawl.ts [origin]  (default http://localhost:3000)
 * Checks every sitemap URL: 200, single H1, title/description present + unique, self-canonical, indexable,
 * valid JSON-LD, internal links resolve (no 404/redirect chains), images have alt; plus robots.txt,
 * sitemap index validity, noindex on private routes, 404 status and redirect behaviour.
 * Writes a machine-readable report to docs/seo-crawl-report.json.
 */
import { hiddenFromGoogle } from "../src/lib/google-focus";
import { writeFileSync, mkdirSync } from "node:fs";
import templates from "../src/generated/page-revisions.json";
import { LOCALE_INFO, localeFromPath } from "../src/i18n/config";

const chineseWords = new Intl.Segmenter("zh-Hans", { granularity: "word" });

const ORIGIN = (process.argv[2] ?? process.env.CRAWL_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
/** The canonical origin pages declare (production host), which may differ from the origin being crawled. */
const CANON = (process.env.CRAWL_CANONICAL ?? ORIGIN).replace(/\/$/, "");
const CONC = Number(process.env.CRAWL_CONCURRENCY ?? 8);
const errors: string[] = [], warnings: string[] = [];
const err = (m: string) => { errors.push(m); };
const warn = (m: string) => { warnings.push(m); };

let transientRetries = 0;
/** Transient upstream answers (429/502/503) are retried with backoff and counted in the report; a URL only fails if it keeps failing. */
async function get(path: string, init: RequestInit = {}) {
  const url = path.startsWith("http") ? path : ORIGIN + path;
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { redirect: "manual", headers: { "User-Agent": "cs2police-seo-crawl" }, ...init });
      if (![429, 502, 503].includes(r.status) || i >= 4) return r;
      transientRetries++;
      if (transientRetries === 1) console.log(`first transient ${r.status} on ${url}: server=${r.headers.get("server")} via=${r.headers.get("via")} rndr-id=${r.headers.get("rndr-id")} body=${(await r.text()).slice(0, 120).replace(/\s+/g, " ")}`);
      else await r.arrayBuffer();
    } catch (e) { if (i >= 4) throw e; }
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
}
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const toLocal = (u: string) => u.replace(CANON, ORIGIN);
const attr = (tag: string, name: string) => new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i").exec(tag)?.[1];
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const q = [...items];
  await Promise.all(Array.from({ length: n }, async () => { for (let it = q.shift(); it !== undefined; it = q.shift()) await fn(it); }));
}

async function main() {
  // robots.txt
  const robots = await (await get("/robots.txt")).text();
  if (!/Sitemap:\s*\S+\/sitemap\.xml/i.test(robots)) err("robots.txt: missing Sitemap directive");
  for (const p of ["/admin", "/dashboard", "/api/"]) if (!robots.includes(`Disallow: ${p}`)) err(`robots.txt: ${p} not disallowed`);
  if (/Disallow:\s*\/\s*$/m.test(robots)) err("robots.txt blocks the whole site");

  const aiRules = robots.split(/\r?\n\r?\n/).find((group) => /^User-Agent: OAI-SearchBot$/im.test(group));
  if (!aiRules || !/^Allow: \/$/im.test(aiRules) || /^Disallow: \/brand/im.test(aiRules)) err("OAI-SearchBot must have access to public pages and icons");
  const icon = await get("/brand/icon-192.png", { headers: { "User-Agent": "Googlebot-Image/1.0" } });
  const bytes = Buffer.from(await icon.arrayBuffer());
  if (icon.status !== 200 || !icon.headers.get("content-type")?.startsWith("image/png") || /noindex/i.test(icon.headers.get("x-robots-tag") ?? "") ||
      bytes.length < 24 || bytes.toString("hex", 0, 8) !== "89504e470d0a1a0a" || bytes.readUInt32BE(16) !== 192 || bytes.readUInt32BE(20) !== 192) {
    err("Googlebot-Image cannot fetch the 192px CS2Police favicon");
  }
  const fallback = await get("/favicon.ico");
  if (fallback.status !== 200 || (await fallback.arrayBuffer()).byteLength < 22) err("Missing root favicon fallback");

  // sitemap index + children
  const idxRes = await get("/sitemap.xml");
  if (idxRes.status !== 200 || !/xml/.test(idxRes.headers.get("content-type") ?? "")) err(`sitemap.xml: status ${idxRes.status} / type ${idxRes.headers.get("content-type")}`);
  const idx = await idxRes.text();
  if (!idx.includes("<sitemapindex")) err("sitemap.xml is not a sitemap index");
  const children = locs(idx);
  const urls: string[] = [];
  let toolUrls: string[] = [];
  const perMap: Record<string, number> = {};
  for (const c of children) {
    const r = await get(toLocal(c));
    const x = await r.text();
    if (r.status !== 200 || !x.includes("<urlset")) { err(`child sitemap ${c}: invalid (status ${r.status})`); continue; }
    const l = locs(x);
    if (!l.length) err("Empty child sitemap in the index: " + c);
    for (const [, day] of x.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
          new Date(day).toISOString().slice(0,10) !== day || day > new Date().toISOString().slice(0,10)) err("Invalid lastmod in " + c);
    }
    if (c.endsWith("/tools.xml")) {
      toolUrls = l;
      if ((x.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) ?? []).length !== l.length) err("Tools sitemap needs a modification date per URL");
    }
    perMap[c.split("/").pop()!] = l.length;
    if (l.length > 50000) err(`child sitemap ${c}: more than 50,000 URLs`);
    urls.push(...l);
  }
  if (new Set(urls).size !== urls.length) err("sitemaps contain duplicate URLs");
  for (const u of urls) if (!u.startsWith(CANON + "/") && u !== CANON) err(`sitemap URL not on canonical origin: ${u}`);

  // Routes with content thresholds, gated experiences, or intentionally non-indexed pages.
  const conditional = new Set(["/briefing", "/chrome-extension/connect", "/configs", "/esports", "/esports/tournaments",
    "/favorites", "/feedback", "/inventory-leaderboard", "/pro-settings", "/roadmap", "/search", "/signin", "/skins", "/stickers",
    "/c/[shareId]", "/lookup/[steamid]", "/share/[token]", "/news/[slug]", "/configs/[slug]", "/inventory-leaderboard/[code]",
    "/esports/schedule/[country]", "/esports/teams/[slug]", "/esports/tournaments/[slug]", "/skins/[slug]", "/stickers/[slug]", "/lineups/[map]/[slug]"]);
  const inventory = urls.map((u) => u.slice(CANON.length));
  for (const pattern of Object.keys(templates)) {
    if (pattern === "#field-note" || pattern.startsWith("/[locale]") || conditional.has(pattern)) continue;
    const matches = new RegExp("^" + pattern.replace(/\[[^\]]+\]/g, "[^/]+") + "$");
    if (!inventory.some((path) => matches.test(path))) err("New route needs sitemap coverage or an explicit exclusion: " + pattern);
  }

  // every sitemap URL
  const titles = new Map<string, string>(), descs = new Map<string, string>();
  const linkTargets = new Map<string, string>(); // internal path -> first page linking to it
  const inbound = new Map<string, number>();
  let jsonLdBlocks = 0;
  await pool(urls, CONC, async (u) => {
    const path = u.replace(CANON, "") || "/";
    const r = await get(toLocal(u));
    if (r.status !== 200) { err(`${path}: status ${r.status} (sitemap URLs must be 200)`); return; }
    if (/noindex/i.test(r.headers.get("x-robots-tag") ?? "")) err(`${path}: X-Robots-Tag noindex on a sitemap URL`);
    const html = await r.text();
    const head = html.slice(0, html.indexOf("</head>") + 7);
    if (path === "/" && !/<link[^>]+rel="icon"[^>]+href="\/brand\/icon-192\.png"/i.test(head)) err("Homepage lost its stable favicon link");
    if (path === "/" || path === "/tools") {
      for (const dest of ["/cs2-cheat-checker", "/chrome-extension", "/report-now"]) {
        if (!html.includes('href="' + dest + '"')) err(path + " missing link to " + dest);
      }
    }
    if (path === "/cs2-cheat-checker" && !["Browse local files", "Your Matches", "replays", ".dem.info"].every(t => html.includes(t))) err("Missing replay download instructions");
    const title = decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "");
    const metas = [...html.matchAll(/<meta\s[^>]*>/g)].map((m) => m[0]);
    const desc = decode(attr(metas.find((m) => /name="description"/.test(m)) ?? "", "content") ?? "");
    if ((path === "/" || path === "/tools") && (!toolUrls.length || !desc.includes(String(toolUrls.length)))) {
      err(`${path}: metadata must reflect the canonical tool count (${toolUrls.length})`);
    }
    if (path === "/tools") {
      const cards = [...html.matchAll(/<a\s[^>]*data-tool-card="[^"]+"[^>]*>([\s\S]*?)<\/a>/g)];
      const hrefs = new Set(cards.map(([card]) => CANON + attr(card, "href")));
      if (toolUrls.length !== cards.length || toolUrls.some((url) => !hrefs.has(url))) err("Directory links differ from the tools sitemap");
      for (const [card, content] of cards) {
        if ((content.match(/<span[^>]*>[^<>]+<\/span>/g) ?? []).length < 2) err(`Missing static tool name or description: ${attr(card, "href")}`);
      }
    }
    const robotsMeta = attr(metas.find((m) => /name="robots"/.test(m)) ?? "", "content") ?? "";
    if (metas.some((m) => /name="googlebot"/.test(m) && /noindex/i.test(m))) err(`${path}: Google-only noindex on a sitemap URL`);
    const links = [...html.matchAll(/<link\s[^>]*>/g)].map((m) => m[0]);
    const canonical = attr(links.find((m) => /rel="canonical"/.test(m)) ?? "", "href");
    if (!title) err(`${path}: missing <title>`); else { if (titles.has(title)) err(`${path}: duplicate title with ${titles.get(title)}`); titles.set(title, path); if (title.length > 70) warn(`${path}: title ${title.length} chars`); }
    if (!desc) err(`${path}: missing meta description`); else { if (descs.has(desc)) err(`${path}: duplicate description with ${descs.get(desc)}`); descs.set(desc, path); if (desc.length < 70 || desc.length > 170) warn(`${path}: description ${desc.length} chars`); }
    if (/noindex/i.test(robotsMeta)) err(`${path}: meta robots noindex on a sitemap URL`);
    if (!canonical) err(`${path}: missing canonical`); else if (canonical.replace(/\/$/, "") !== u.replace(/\/$/, "")) err(`${path}: canonical ${canonical} is not self-referencing`);
    const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
    if (h1 !== 1) err(`${path}: ${h1} <h1> elements (expected exactly 1)`);
    const locale = localeFromPath(path);
    const expectedLang = LOCALE_INFO[locale].htmlLang;
    const actualLang = attr(/<html\b[^>]*>/i.exec(html)?.[0] ?? "", "lang");
    if (actualLang !== expectedLang) err(`${path}: expected html lang ${expectedLang}, found ${actualLang ?? "none"}`);
    if (!metas.some((m) => /property="og:title"/.test(m))) err(`${path}: missing og:title`);
    if (!metas.some((m) => /property="og:image"/.test(m))) err(`${path}: missing og:image`);
    if (!metas.some((m) => /name="viewport"/.test(m)) && !/name="viewport"/.test(head)) err(`${path}: missing viewport`);
    // Server-rendered content must exist without JavaScript.
    const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const words = locale === "zh"
      ? Array.from(chineseWords.segment(text)).filter((part) => part.isWordLike).length
      : text.split(" ").length;
    if (words < 250) err(`${path}: only ${words} words in server HTML (thin or client-only)`);
    for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      jsonLdBlocks++;
      try { const d = JSON.parse(m[1]); if (!d["@context"] && !Array.isArray(d)) err(`${path}: JSON-LD without @context`); } catch { err(`${path}: invalid JSON-LD`); }
    }
    if (!/application\/ld\+json/.test(html)) err(`${path}: no structured data`);
    for (const m of html.matchAll(/<img\s[^>]*>/g)) if (attr(m[0], "alt") === undefined) err(`${path}: <img> without alt`);
    for (const m of html.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>/g)) {
      let h = decode(m[1]);
      if (h.startsWith(CANON)) h = h.slice(CANON.length) || "/";
      if (!h.startsWith("/") || h.startsWith("//")) continue;
      h = h.split("#")[0].split("?")[0] || "/";
      if (!linkTargets.has(h)) linkTargets.set(h, path);
      if (h !== path) inbound.set(h, (inbound.get(h) ?? 0) + 1);
    }
  });

  // internal links resolve without redirect or error
  // Sign-in-gated areas legitimately redirect anonymous visitors; they are checked separately below.
  const skip = /^\/(api\/|dashboard|admin|cases|checkout|signin|match-review|vault)/;
  await pool([...linkTargets.keys()].filter((h) => !skip.test(h)), CONC, async (h) => {
    const r = await get(h);
    if (r.status >= 300 && r.status < 400) err(`internal link ${h} (from ${linkTargets.get(h)}) redirects to ${r.headers.get("location")}`);
    else if (r.status !== 200) err(`broken internal link ${h} (from ${linkTargets.get(h)}): ${r.status}`);
    await r.arrayBuffer();
  });

  // orphan check: every sitemap URL has at least one inbound internal link
  for (const u of urls) { const p = u.replace(CANON, "") || "/"; if (p !== "/" && !inbound.get(p)) err(`${p}: orphan (no inbound internal links from sitemap pages)`); }

  // Pages hidden from Google (src/lib/google-focus.ts) must stay online, open to other engines, and out of the sitemaps.
  const hidden = [...linkTargets.keys()].filter((h) => hiddenFromGoogle(h));
  if (hidden.some((h) => inventory.includes(h))) err("A page hidden from Google is listed in a sitemap");
  for (const h of ["/lineups/", "/skins/"].flatMap((p) => hidden.filter((x) => x.startsWith(p)).slice(0, 2))) {
    const html = await (await get(h)).text();
    if (!/<meta[^>]+name="googlebot"[^>]+noindex/i.test(html)) err(`${h}: hidden page is missing its Google-only noindex`);
  }

  // private routes: noindex + not in sitemap
  for (const p of ["/admin", "/dashboard", "/signin", "/checkout/CSP-TEST", "/lookup/76561197960287930", "/cases/CSP-TEST"]) {
    const r = await get(p, { redirect: "follow" });
    const html = await r.text();
    const ni = /noindex/i.test(r.headers.get("x-robots-tag") ?? "") || /<meta[^>]+name="robots"[^>]+noindex/i.test(html);
    if (!ni) err(`${p}: private route is indexable`);
    if (urls.some((u) => u.replace(CANON, "").startsWith(p.split("/").slice(0, 2).join("/")) && p !== "/signin")) err(`${p}: private section present in sitemap`);
  }

  // 404 + URL normalisation
  const nf = await get("/this-page-does-not-exist-" + Date.now());
  if (nf.status !== 404) err(`unknown URL returns ${nf.status}, expected 404`);
  const up = await get("/Tools");
  if (!(up.status === 308 || up.status === 301) || !/\/tools$/.test(up.headers.get("location") ?? "")) err(`/Tools: expected permanent redirect to /tools, got ${up.status}`);
  const ts = await get("/tools/");
  if (!(ts.status === 308 || ts.status === 301)) err(`/tools/: expected permanent redirect, got ${ts.status}`);

  // feeds and AI-readable files
  for (const [p, re] of [["/cs2-cheat-checker", /Upload a demo for free/], ["/llms.txt", /cs2-cheat-checker/], ["/news/rss.xml", /<rss/], ["/manifest.webmanifest", /"name"/]] as const) {
    const r = await get(p); const t = await r.text();
    if (r.status !== 200 || !re.test(t)) err(`${p}: status ${r.status} or unexpected body`);
  }

  const report = { origin: ORIGIN, canonicalOrigin: CANON, crawledAt: new Date().toISOString(), sitemapUrls: urls.length, perSitemap: perMap, internalLinkTargets: linkTargets.size, jsonLdBlocks, transientRetries, errors, warnings };
  mkdirSync("docs", { recursive: true });
  writeFileSync(process.env.CRAWL_REPORT ?? "docs/seo-crawl-report.json", JSON.stringify(report, null, 2));
  console.log(`seo-crawl ${ORIGIN}: ${urls.length} sitemap URLs, ${linkTargets.size} internal link targets, ${jsonLdBlocks} JSON-LD blocks`);
  console.log(`per sitemap: ${JSON.stringify(perMap)}`);
  for (const w of warnings.slice(0, 40)) console.log("warn  " + w);
  for (const e of errors) console.error("ERROR " + e);
  console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(errors.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
