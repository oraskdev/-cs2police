# Build status

Last updated: 2026-12-06. Live at **https://cs2police.com**. This file states what is shipped, what is deliberately
off, what is not built, and what needs the owner. Evidence for every "verified" is in `TEST_REPORT.md` and `SEO_AUDIT.md`.

## Shipped and verified in production

| Area | State |
|---|---|
| Public site | Server-rendered, canonical host with TLS, 266 indexable URLs, 0 crawl errors |
| Tools | **51 working tools** (10 Steam and reporting, 13 gameplay, 27 settings and config, 1 economy), each with tests, formula or data source, and last-reviewed date |
| Reporting | Report assistant that prepares a private case and sends the user to Steam's own report screens. Nothing is submitted automatically, no ban is promised, there are no public accusation pages |
| Steam data | Profile and ban lookups from the official Steam Web API, labelled account-wide with fetch time |
| Reference content | 36 guides, 150 console command pages with search, 10 map callout pages |
| Accounts | Steam OpenID sign-in, dashboard, private cases, watchlist, saved configs, data export, account deletion |
| Admin control centre | 35 screens: overview, search, users, user metrics, staff and roles, support, cases, abuse, ban monitoring, finance, orders, webhooks, analytics, SEO, growth, content, social queue, tools, jobs, system, settings, audit. Role-based access (owner, admin, support, content editor, analyst), mandatory authenticator app, re-authentication for sensitive actions, append-only audit log |
| SEO and AI discovery | Sitemap index, structured data, canonical tags, hreflang infrastructure, `robots.txt` that admits AI crawlers, `llms.txt`, IndexNow, share images |
| Growth worker | Background jobs: official patch-note fetch with AI-drafted summaries held for human approval, ban-status monitoring for watchlists, IndexNow pings, social post drafts, retention cleanup, alerting |
| Distribution | Installable web app, embeddable calculators, RSS, Discord slash commands (registered, endpoint verified by Discord), Telegram bot `@CS2PoliceBot` (webhook set), browser extension source in `extension/` |
| Measurement | Cookieless first-party analytics; Google Tag Manager and Microsoft Clarity on public pages only |
| Email | Sending domain verified (DKIM, SPF); DMARC record published |
| Quality | 825 unit and integration tests, 14 end-to-end tests, Lighthouse mobile performance 94–98, accessibility 100, SEO 100 |

## Built, but switched off on purpose

| Feature | Why it is off | How to turn it on |
|---|---|---|
| **Paid Enhanced Report ($2.99, NOWPayments)** | Real crypto charges need the owner's explicit approval and a legal review of the refund policy. Fully implemented and tested against a mocked provider; never exercised with real money | `ADMIN_GUIDE.md` section 6. The switch refuses to turn on without a reason and configured keys |
| **FACEIT module** (profile finder, stats) | FACEIT has not issued an API key. The pages answer 404 and are not linked or listed anywhere | `/admin/tools` → add the key → switch on (`ADMIN_GUIDE.md`). Not yet tested against the live FACEIT API |
| Email notifications | No message has been sent to a real inbox yet | `flag.email_notifications` in `/admin/settings` after a test send |
| Automatic publishing of AI news drafts | Drafts must be reviewed by a person | Leave off unless the owner accepts unreviewed publishing |
| Evidence file uploads | Needs malware scanning and private storage first | Not available as a switch |

## Declared but unavailable (honest "unavailable" pages, not indexed, not counted)

`cs2-inventory-lookup`, `cs2-inventory-value`, `cs2-skin-price-comparison`, `cs2-tournament-calendar`. Each needs a
licensed or permitted data source (inventory and price data, tournament schedules) that does not exist yet.

## Not built

| Item from the specification | Status |
|---|---|
| News, lineups and pro-settings content | Sections and sitemaps exist and are empty. No invented entries were published. News fills as Valve posts updates and drafts are approved |
| Translations | hreflang and locale infrastructure only; English content only |
| Automatic posting to X, Discord channels or Telegram channels | Drafts are generated for approval; nothing is posted automatically |
| Promo codes, media uploads in the CMS, scheduled publishing | Not implemented |
| Separate staging environment | Not created (budget). CI plus a local production build stand in for it; production and test never share a database or secrets |
| Published browser extension | Source is ready; publishing needs the owner's Chrome Web Store account |
| Recovery codes for staff two-factor | Not implemented; a lost authenticator is reset by the owner (`ADMIN_GUIDE.md`) |

## Owner actions

In priority order.

1. **Set `OWNER_STEAM_ID` in Render** (cs2police → Environment) to your 17-digit SteamID64. Until then nobody can
   reach the admin area in production. After the redeploy, sign in with Steam and enrol your authenticator app at `/admin`.
2. **Rotate the credentials that were pasted into the chat**: Discord bot token, Telegram bot token, and the API
   keys supplied at the start (Steam, Resend, NOWPayments, Spaceship, Render, Anthropic). Steps per key are in
   `OPERATIONS.md`.
3. **Search engines:** press Verify in Google Search Console and Bing Webmaster Tools, then submit
   `https://cs2police.com/sitemap.xml`. For Yandex, add the site and send the DNS TXT verification value.
4. **Decide on a cookie consent banner.** Google Tag Manager and Clarity load on public pages without one. Clarity
   records sessions; for EU and UK visitors this normally requires consent. Until decided, the tags can be removed
   by clearing `GTM_ID` and `CLARITY_ID` in Render.
5. **Legal review** of the privacy notice, terms, refund policy and governing-law clause before taking payments.
6. **Approve live payments** explicitly, then follow `ADMIN_GUIDE.md` section 6, starting with one small real order.
7. **Domain renewal:** `cs2police.com` is registered for one year with auto-renew off. Turn auto-renew on at Spaceship.
8. **Set a spending alert** in Render billing.
9. **FACEIT:** when the key arrives, add it at `/admin/tools` and run the two checks described there.
10. **Repository:** all work is on branch `claude/magical-edison-qsx6fb`, which is the repository's only branch. No
    pull request could be opened because there is no base branch. Rename it to `main` (and update the branch in Render) when convenient.

## Cost

| Item | Cost |
|---|---|
| Render web service (starter) | about $7 / month |
| Render Postgres (basic 256 MB) | about $6–7 / month |
| Domain, 1 year | one-off, see the Spaceship order |
| Steam API, Resend, Discord, Telegram, Clarity, Tag Manager | $0 at current usage |
| Anthropic API | usage-based, a few cents per patch-note draft |

Run rate is about **$14 / month**, under the $30–80 target and inside the $100 initial budget. Confirm actual
charges on the Render and Spaceship billing pages; they were not readable from this deployment.

## Security follow-ups

- Nonce-based Content Security Policy (inline scripts are currently allowed because the framework and the two analytics tags need them).
- Upgrade Prisma 6 → 7 to clear 4 advisories in its command-line tooling (`TEST_REPORT.md`).
- External penetration test.
- A CDN or web application firewall in front of the origin, and an off-site copy of database backups.
- Staff two-factor recovery codes.

## Known caveats

- Some reference values rest on community documentation that could not be re-read automatically (a few launch
  options; PUBG, Apex Legends and zoom-sensitivity conversions). Treat those values as best available, not confirmed.
- Lighthouse was run with the analytics tags blocked; real-visitor performance will be somewhat lower.
- The site is new: there are no rankings, backlinks or traffic figures to report, and none are claimed.

## Release notes, 2026-12-09 (universal search, favorites)

- **Universal search.** Search button in the header (desktop and mobile), `Ctrl+K` / `Cmd+K` or `/` from any page.
  One small cached JSON index at `/search-index.json` (tools, core pages, maps, callouts, guides, console commands,
  published news; regenerated at most every 10 minutes) built from pluggable sources in `src/lib/search/sources.ts`
  (`SEARCH_SOURCES` / `registerSearchSource`; pro settings, lineups and esports add a source once they have verified
  entries). Matching runs in the browser with a small typo-tolerant scorer (`src/lib/search/fuzzy.ts`: exact, prefix,
  substring, Damerau-Levenshtein ≤ 1, ≤ 2 for long words). Accessible dialog (combobox + listbox,
  `aria-activedescendant`, focus trap, focus restored on close). Recent searches are kept in `localStorage` only and
  can be cleared. `/search?q=` is the no-JavaScript fallback and is `noindex`.
- **Search analytics.** Event `site_search` with `q` (lowercase, ≤ 60 chars), `results` and `noResults` only — no
  personal data. Shown with the older tools-directory `search` event in `/admin/analytics` ("Top internal searches",
  "No-result searches") and in the SEO screen's no-result list.
- **Favorites.** Star button on every live tool page, on tool cards, on map pages and on tools-directory category
  headings. Anonymous favorites live in `localStorage`; signed-in favorites are stored in `UserFavorite`
  (migration `20261209120000_user_favorites`, additive) through `GET/POST/PUT/DELETE /api/me/favorites` (session
  required, same-origin check, 300 changes per hour). On the first signed-in page load, browser favorites are merged
  into the account (idempotent: duplicates and unknown items are skipped) and the browser copy is removed.
  Managed on `/favorites` (works without an account, `noindex`) and the dashboard's Favorites tab: reorder with
  up/down buttons, remove, clear all. Favorites are included in the data export and deleted with the account.
- **Recently used tools are browser-only by design.** Opening a tool page records it in `localStorage`
  (`cs2p:recentTools`, last 20). There is no server-side history table: it would add personal browsing data to the
  account for little benefit. Clear it on `/favorites`.
- **Admin.** `/admin/analytics` shows "Favorites per tool" and "Favorite maps & categories": all-time counts of
  signed-in accounts per item. Who favorited what is never shown.

## Release notes, 2026-12-06 (giveaway, inventory, widgets, API, email)

| Item | State | Evidence / what is missing |
|---|---|---|
| Christmas giveaway (10 pairs of gloves, ends 31 Dec 2026 23:59 UTC) | Live | Page, rules, site-wide bar, entry API and admin tracking return 200 in production; 26 integration tests. The owner confirmed on 2026-12-06 that the rules passed legal review |
| Giveaway social figure | Live | `giveaway.social_joined` is the owner's own count of people who joined on social channels. At the owner's instruction it is added to the on-site entries in the page counter, labelled "Joined"; the draw and the admin entry list use on-site entries only |
| Inventory value tool | **Deployed, not working in production** | Steam's official inventory API returns nothing for other accounts with a normal Web API key, and Steam answers HTTP 429 to the public inventory endpoint from the host's shared IP address (seen in production logs on 2026-12-06). Needs a dedicated-IP relay (`INVENTORY_RELAY_URL`, `INVENTORY_RELAY_KEY`) or a paid inventory data provider. Price data (Skinport) works |
| Inventory leaderboard | Empty until the above is fixed | Seed accounts from published rankings are configured in `INVENTORY_SEEDS`; nothing is listed until Steam returns a public inventory |
| Widgets and developer API v1 | Live | 56 tests; `/widgets`, `/developers`, `/widget.js` return 200, `/api/v1/*` returns 401 without a key |
| Branded HTML email | Live | Template unit tests; rendered preview checked at desktop and phone width; no real message sent to an inbox since the change |
| `rpsteamcommunity.com` shortcut domain | Not possible at the registrar | Spaceship refused the name ("contains restricted words"). The working shortcut is swapping `steamcommunity.com` for `cs2police.com` in a profile link (`/rp`) |
| Giveaway prize change | Live after this deploy | Owner decision 2026-12-06: the prize is 5 knives + 5 pairs of gloves (10 winners; first 5 drawn receive a knife, next 5 gloves). The rules page shows the new prize text. The earlier legal review covered the 10-gloves wording, so the changed prize and the allocation sentence have not been reviewed. Hero artwork supplied by the owner, item names removed, captioned "Image for illustration only" |
| Browser extension v1.2.0 (report helper, one-click) | Source ready, **not published, not tested on live Steam** | `extension/`: opens Steam's report form from the site's "Report on Steam" button, selects the reason, fills the text; never presses Submit. Two one-click entry points: pick a reason in the popup on a Steam profile, or press “Report on Steam” on the site. The content script opens Steam’s form, selects the reason, fills the text and highlights Steam’s own Submit button; it never presses Submit (that would make it a mass-reporting tool and breaks “never automate Steam reports”). Verified only against a stand-in page (`tests/e2e/extension.spec.ts`); Steam’s signed-in page could not be inspected here. Needs the owner to test on a signed-in Steam account and to publish with a Chrome Web Store account |
