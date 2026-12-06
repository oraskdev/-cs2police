# SEO audit

Audit date: 2026-12-06, against production (`https://cs2police.com`). Strategy and keyword mapping are in
`SEO_STRATEGY.md`; this file records what was measured. Raw crawl output: `docs/reports/seo-crawl-production.json`.

## Result

**Release-blocking checks pass: 0 errors across all 266 indexable URLs.** 11 low-priority title-length warnings remain.

## What the crawl checks, on every sitemap URL

`scripts/seo-crawl.ts` fetches the sitemap index, every child sitemap and every listed URL, and fails the build
(it also runs in CI) on any of the following:

- status is not 200, or the page redirects;
- missing or duplicate `<title>`, missing meta description, missing or multiple `<h1>`;
- canonical missing, not absolute, or not equal to the page's own URL on the canonical host;
- a `noindex` page inside a sitemap;
- invalid JSON-LD;
- an internal link that does not resolve (all 279 distinct internal link targets were requested);
- a private route (`/admin`, `/dashboard`, `/cases`, `/checkout`, `/lookup/*`, `/signin`) appearing in a sitemap.

| Measure | Value |
|---|---|
| URLs in sitemaps | 266 |
| Errors | 0 |
| Internal link targets checked | 279, none broken |
| JSON-LD blocks parsed | 617, all valid |
| Requests retried for transient errors | 0 |
| Duplicate titles / descriptions | 0 |

## Indexable inventory

| Sitemap | URLs | Content |
|---|---|---|
| `/sitemaps/pages.xml` | 19 | Home, report hub, report-bot explainer, tools directory, guides and commands indexes, about, legal, media kit, research |
| `/sitemaps/tools.xml` | 51 | Working tools only |
| `/sitemaps/guides.xml` | 36 | Guides |
| `/sitemaps/commands.xml` | 150 | Console command reference pages |
| `/sitemaps/maps.xml` | 10 | Map callout pages |
| `/sitemaps/news.xml`, `lineups.xml`, `settings.xml`, `languages.xml` | 0 | Empty until that content exists; no placeholder pages are published |

Submit one URL to Google Search Console, Bing Webmaster Tools and Yandex Webmaster:
**`https://cs2police.com/sitemap.xml`** (it is an index that links the files above, and is also declared in `robots.txt`).

## Technical foundation, verified in production

| Item | Status | Evidence |
|---|---|---|
| Server-rendered HTML | Pass | Titles, headings, body copy and JSON-LD are in the initial HTML of every crawled page |
| One canonical host | Pass | `http://`, `www.` and the hosting domain all 301 to `https://cs2police.com`; upper-case paths and trailing slashes redirect |
| Canonical tags | Pass | Self-referencing absolute canonical on every indexable page |
| `robots.txt` | Pass | Allows public content, disallows private and API routes, names the sitemap; AI crawlers (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended and others) are explicitly allowed on public content |
| Private pages | Pass | `noindex` meta plus `X-Robots-Tag: noindex, nofollow, noarchive`; absent from sitemaps |
| Structured data | Pass | `Organization` + `WebSite` (home), `SoftwareApplication` + `FAQPage` + `BreadcrumbList` (tools), `Article` + `BreadcrumbList` (+ `FAQPage` where there is a visible FAQ) on guides, commands and maps |
| hreflang | Pass (infrastructure) | `en` and `x-default` emitted; other locales are added only when translated pages exist |
| Open Graph / Twitter cards | Pass | Generated share image per page under `/og` |
| 404 handling | Pass | Unknown URLs return a real 404 status with a helpful page; 404s are logged for the admin SEO screen |
| Disabled or optional tools | Pass | Unavailable tools are `noindex` and out of the sitemap; FACEIT module pages return 404 until enabled |
| `llms.txt` | Pass | `/llms.txt` lists core pages and all live tools with one-line descriptions |
| IndexNow | Ready | Key file served at `/indexnow-key.txt`; published content is pinged to IndexNow (used by Bing and Yandex) |
| Core Web Vitals (lab) | Pass | Mobile LCP 2.1–2.8 s, CLS 0 on all measured pages; see `TEST_REPORT.md` |
| Lighthouse SEO | 100 | On every page measured, mobile and desktop |

## Search engine ownership

- **Google Search Console:** DNS TXT record is in place. Press Verify in Search Console, then submit the sitemap.
- **Bing Webmaster Tools:** DNS CNAME record is in place. Press Verify, then submit the sitemap. Bing can also import the site from Search Console.
- **Yandex Webmaster:** not set up yet. Add the site there, choose DNS verification, and send the TXT value; it will be added to DNS the same way.

## Open findings

| Priority | Finding | Action |
|---|---|---|
| Low | 11 titles are 71–73 characters and may be truncated in results: 6 guides (`steam-account-security-for-cs2-players`, `what-to-do-if-you-are-falsely-banned-or-reported`, `fix-cs2-crashing-on-startup`, `fix-cs2-rubberbanding-and-teleporting`, `cs2-secure-mode-and-trusted-launch-errors`, `cs2-utility-basics`) and 5 command pages with long command names | Shorten guide titles in the next content pass; command titles are constrained by the command name |
| Low | The homepage title was 74 characters | Fixed (now under 60) |
| Info | New domain with no backlinks or search history | Expected. Organic visibility depends on indexing over the coming weeks and on the outreach plan in `SEO_STRATEGY.md`. No rankings or traffic figures are claimed |
| Info | News, lineups and pro-settings sections have no indexable content yet | They stay out of the sitemap until real content exists (`CONTENT_BACKLOG.md`) |
| Info | Field data (real-user Core Web Vitals) does not exist yet | Review in Search Console after about 28 days of traffic |
| Decision | Google Tag Manager and Microsoft Clarity load on public pages without a consent banner (they are skipped on private pages and for visitors sending Global Privacy Control or Do Not Track) | Owner decision on a consent banner for EU/UK visitors; see `BUILD_STATUS.md` |

## Not measured

Rankings, impressions, backlinks and indexed-page counts: the site went live on the audit date, so none of these
exist yet. Rich-result eligibility was checked by validating JSON-LD syntax and types, not by Google's Rich Results Test.
