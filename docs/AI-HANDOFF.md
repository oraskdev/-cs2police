# CS2Police: handoff for the next AI assistant

Last updated: 2026-12-09 · Live commit: `c929227` · Site: https://cs2police.com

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
npx vitest run                          # 1334 tests, needs local Postgres (cs2police_test)
npm run build && npm start &            # e2e needs the server already running on :3000
npx playwright test --trace off         # 51 tests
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

## 4. What changed today

| Area | Change | Files |
|---|---|---|
| Festive snow | Moved behind content (`body { isolation: isolate }`, `.snow { z-index: -1 }`). Now shown only in the side gutters on screens of 1280px and wider; hidden on phones. | `src/app/globals.css` |
| Header | Solid background (was translucent and see-through when scrolled). Garland dots removed. The account and sign-in buttons are hidden below `lg` (they're in the ☰ menu) to stop mobile overflow. | `src/components/Header.tsx`, `src/components/HeaderClient.tsx` |
| Admin top bar | Search takes a full-width row on phones (it showed as an empty box). Header is opaque. | `src/components/admin/Shell.tsx`, `src/app/admin/(panel)/layout.tsx` |
| Worker heartbeat | Also written on a 20-second timer, so long jobs (inventory crawl) no longer show the worker as "Stale". | `src/lib/jobs/queue.ts` |
| Search Console page | Window now ends yesterday with `dataState: "all"` (preliminary data included and labelled). Before, it ended 3 days ago and showed "No data" for this new site. | `src/lib/admin/gsc-core.ts`, `src/lib/admin/gsc.ts`, `src/app/admin/(panel)/seo/search-console/page.tsx`, `tests/unit/core/gsc.test.ts` |
| Inventory | Background jobs (`officialOnly`) never call steamwebapi.com. After a 402 from steamwebapi, it is skipped for 24 hours; after a 429, for 10 minutes. | `src/lib/inventory.ts` |

All checks passed before deploy: tsc, eslint, vitest 1334/1334, Playwright 51/51, and secret scan clean.

## 5. Open problems (needs owner decision)

### Inventory value checker cannot value inventories (BLOCKED)

Verified from the Render server on 2026-12-09:

| Source | Result |
|---|---|
| steamwebapi.com (`STEAMWEBAPI_KEY`) | HTTP 402. The free package allows 10 requests a month; it is used up and resets on 2027-01-06. |
| Steam official `IEconService/GetInventoryItemsWithDescriptions` | HTTP 200 but `{"response":{}}`. It doesn't return inventories for a normal (non-publisher) key. |
| `steamcommunity.com/inventory/...` | HTTP 429. Steam rate-limits Render's outbound IPs. |

There are two fixes, and both cost money, so they need owner approval:
1. **Paid steamwebapi.com plan.** No code change is needed.
2. **A small relay server on a non-cloud-flagged IP** (e.g. Hetzner). The code already supports it through the `INVENTORY_RELAY_URL` and `INVENTORY_RELAY_KEY` env vars; the relay must proxy `GET /{steamId}/730/2?l=english&count=2000` to steamcommunity.com.

Until then the page correctly says Steam isn't responding and shows no fake value.

### Other items
- **Footer copy** mentions "Mass Report / paid mass report". The owner should review it against the "no automated mass-reporting" rule.
- **Keys:** API keys pasted in chat earlier should be rotated.
- **Not built yet:**
  - Team Finder, team workspace, tournament organizer.
  - Public config library.
  - Price history, which also blocks price alerts, the portfolio and inventory value history.
  - Server-side demo parser.
  - Web Push notifications, plus an update prompt for the installed app.
  - Briefing email.
  - Translations (the languages sitemap is intentionally empty until translations are human-reviewed).
- **Datasets:** the Case Hardened pattern database is unavailable because no commercially licensed dataset was found. Lineup and pro-settings pages are not indexed until verified datasets exist.

## 6. Integration status (2026-12-09)

| Integration | Status |
|---|---|
| Steam Web API | Working: profiles, bans, server browser |
| Anthropic / OpenAI | Working: coach models `claude-haiku-5-5` / `claude-sonnet-5-5`, OpenAI as fallback |
| PandaScore | Working: /esports, 120 esports sitemap URLs |
| Google Search Console | Working: data exists from 2026-12-08 onward |
| steamwebapi.com | Quota exhausted (free plan) |
| Discord, Telegram, Resend, NOWPayments, Clarity, GTM, IndexNow, Leetify | Configured; see `/admin/integrations`. No real payment test was done (owner authorization required). |
