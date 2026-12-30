# CS2Police: handoff for the next AI assistant

Last updated: 2026-12-09 · Live commit: `f951a6c` (check `/api/health`) · Site: https://cs2police.com

## Pages offered to Google (30 December 2026)

Google impressions fell from about 1,000 to 15 a day in mid-December, with 143 confirmed indexed pages out of 4,075 submitted.
`src/lib/google-focus.ts` is the single place that decides what Google is offered:

- Skin details, lineup details and all translations carry a `googlebot` noindex and are not in the sitemaps. They stay online and open to other search engines and assistants.
- A news story is offered for 7 days, then only if Search Console reports it as indexed.
- To bring a section back, change its switch in `GOOGLE_SECTIONS`. Do not re-add these pages to the sitemaps elsewhere.
- Reviewing translations no longer makes them visible to Google while that switch is off.

## 1. Project at a glance

- **Stack:** Next.js 16 (App Router), React 19, TypeScript strict, Tailwind v4, Prisma 6.19, PostgreSQL 16.
- **Hosting:** Render web service `srv-dcalvph7lnhs73c12ht0`. Background jobs run in the same process (`src/lib/jobs/queue.ts`).
- **Repo:** `oraskdev/-cs2police`. The branch `claude/magical-edison-qsx6fb` is both the default and the production branch.
  - Every push auto-deploys, migrations included.
  - Two AIs push to this branch. Always `git fetch` and merge before pushing.
- **Live commit:** check `GET /api/health`, which returns `{"status":"ok","commit":"<sha>"}`.
- **Full per-section status:** see `docs/CS2POLICE-MASTER-COMPLETION-REPORT.md`, which covers all 41 spec sections.

## 2. Product rules (owner's, non-negotiable)

1. **The report tool is the main product.** The homepage hero must stay "Report a CS2 cheater" with the profile box and the "Prepare report" button above the fold. All companion features are secondary.
2. Never automate Steam reports. The Chrome extension never presses Submit; users submit themselves.
3. No ban promises. Never fabricate stats, prices, player data or reviews.
4. Never ask for a Steam password, cookies or Steam Guard codes.
5. No secrets in Git or browser JS. Keys live only in Render env vars. Run `npx tsx scripts/secret-scan.ts` before committing.
6. No purchases (plans, servers, domains) without the owner's explicit OK.
7. FACEIT API is optional. The owner will not do KYC; use official profile links and manually entered Elo instead.
8. No gambling, case betting or wagering. Recoil training stays in the browser only: no macros or input automation.
9. Private pages (`/admin`, `/dashboard`, `/vault`, `/match-review`, `/c/*`, etc.) must stay noindex and out of the service-worker cache.
10. Never change a test just to hide a regression. If a spec change requires a test change, add a comment saying why.

## 3. How to work on it

```bash
npm ci
npx prisma generate
DATABASE_URL=postgresql://cs2:cs2@localhost:5432/cs2police npx prisma migrate deploy
npx tsc --noEmit
npx eslint src tests --quiet
npx vitest run                          # 1907 tests, needs local Postgres (cs2police_test)
npm run build && npm start &            # e2e needs the server already running on :3000
npx playwright test --trace off         # 55 tests
npx tsx scripts/seo-crawl.ts http://localhost:3000   # then revert docs/seo-crawl-report.json
npx tsx scripts/secret-scan.ts
```

**Code conventions:**
- **API routes:** `route()` (same-origin CSRF check), `body(req, zodSchema)` and `json()` from `src/lib/http.ts`. `HttpError` and `requireUser` come from `src/lib/session.ts`.
- **Admin pages:** `adminPage("permission")`. The admin nav is in `src/components/admin/nav.ts`.
- **Tools:**
  - Registry: `src/tools/registry.ts`.
  - Every tool needs a `department` and its own SVG glyph in `src/components/icons/glyphs.ts` (a test enforces this).
- **External calls:** go through `providerFetch` (circuit breaker and usage tracking).

## 4. Latest state (end of the Final Completion Order)

The authoritative per-requirement status, test numbers, integration health and sitemap counts are in `docs/CS2POLICE-MASTER-COMPLETION-REPORT.md`. This section is the short version for picking up work.

### What was added in this round

| Area | Where |
|---|---|
| Config library (ratings, reports, moderation, duplicate detection) | `src/lib/config-library/`, `/configs`, `/admin/configs` |
| Teams, finder, tournaments | `src/lib/community/`, `src/lib/tournaments/`, `/teams`, `/tournaments` (signed in) |
| Skins catalogue, price snapshots, portfolio, wishlists, alerts, manual inventory import | `src/lib/skins/`, `/skins`, `/stickers`, `/skins/portfolio`, `src/tools/inventory/InventoryTools.tsx` |
| Demo parsing worker | `src/lib/demo/`, jobs `demo.parse` and `demo.cleanup`, `/match-review/demos` |
| Notifications, Web Push, PWA update prompt, briefing email, training and match reminders | `src/lib/notify/`, `src/lib/pwa/`, `public/sw.js` (v3) |
| Share cards | `src/lib/cards/`, `/dashboard/share-cards` |
| Weapons, lineups, map training, guides | `/weapons`, `/lineups`, `/maps/[map]/training`, `/guides` |
| i18n (12 locales, all noindex until reviewed) | `src/i18n/`, `/admin/translations`, rewrite in `src/proxy.ts` to `/intl/[locale]` |
| SEO change engine (title/description overrides with 28-day evaluation and rollback) | `src/lib/seo-overrides*.ts`, `/admin/seo/changes`; exported at build to `src/generated/seo-overrides.json` |
| SEO growth intelligence | `src/lib/seo-growth*.ts`, `/admin/seo/growth` |
| Discord integration test now counts servers and links to the bot invite | `src/lib/integrations.ts` |

### Price history storage (important on the 1 GB database)
- Per-item `PriceSnapshot` rows are written only for items at or above the `prices.history_min_cents` setting (default $5) and for items a user follows.
- Every priced item goes into one gzipped `PriceDayArchive` row per day.
- Per-item rows older than 90 days are cut to Mondays only; they are deleted after 400 days. Archives are kept for 730 days.
- Code: `src/lib/skins/history.ts`.
- Do not go back to writing all ~37k items per day: that was ~8.5 MB/day.

### Production access patterns
- The production database has no external IP allowlist.
- To query it, post a one-off Render job on the web service that runs a small Node script with `@prisma/client`, then read the job's logs. Print with a BigInt-safe JSON replacer.
- New environment variables take effect at the next deploy.

### Gotchas
- `next.config.ts` sets `deploymentId` from `RENDER_GIT_COMMIT`. This stops stale tabs from loading missing CSS after a deploy, so keep it.
- `src/app/intl/[locale]/layout.tsx` needs `dynamicParams = true`. With `false`, the nested department and guide routes 404.
- The private path list lives in three places that must agree: `src/proxy.ts` (`PRIVATE`), `src/app/robots.ts` and `public/sw.js`.
- `scripts/seo-crawl.ts` rewrites `docs/seo-crawl-report.json`. Revert it unless you mean to commit it.
- Agent worktrees under `.claude/worktrees` get picked up by `eslint .`. Remove them once they are merged.

## 5. Open problems (needs owner decision)

- **OpenAI** credit is exhausted (429), so the coach has no fallback. Its primary provider, Anthropic, works.
- **Discord bot** is in 0 servers; the invite link is on `/admin/integrations`.
- **Inventory lookups for arbitrary profiles:**
  - steamwebapi.com returns 402 (free plan used up; resets 2027-01-06).
  - Steam rate-limits Render's IPs.
  - Options, both paid: a steamwebapi plan, or a relay host via `INVENTORY_RELAY_URL` / `INVENTORY_RELAY_KEY`.
  - The manual JSON import works today.
- **Translations:** 0 reviewed. Turkish covers 20/20 pages; the other locales 5/20.
- **Datasets:**
  - Case Hardened and pro settings: no licensed source.
  - Recoil patterns are labelled illustrative.
- **Owner-authored content that conflicts with the rules:**
  - the BanCounter "VAC bans we made happen" counter;
  - the "Report Successful!" simulated confirmation;
  - paid "Mass Report" wording.
  Ask the owner; do not change these unilaterally.
- **Optional:** `RENDER_DEPLOY_HOOK_URL`, so approved SEO changes publish without a code deploy.
- **Security:** rotate any keys that were pasted into chat.
- **Dependencies:** `npm audit` shows 4 high findings inside the Prisma CLI; the fix needs a Prisma 7 upgrade.

## 6. Integration status (2026-12-09, from the Render server)

| Integration | Status |
|---|---|
| Steam Web API, Anthropic, PandaScore, Resend, Telegram | 200, working |
| OpenAI | 429, credit exhausted |
| Discord | Token valid, but the bot is in 0 servers |
| NOWPayments | Status endpoint 200. No payment tested (owner authorization required). |
| Skinport | Working through the app's jobs. Rate limit is about 8 requests per 5 minutes. |
| steamwebapi.com | 402, quota exhausted |
| Google Search Console | Configured; inspect and audit jobs run |
| Web Push (VAPID) | Configured |
| FACEIT | Not configured (optional) |
