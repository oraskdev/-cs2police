# CS2Police — project brief for an AI assistant

This file is a self-contained briefing. Give it to an AI assistant (or a new developer) so it can work on
CS2Police without any other context. It contains no secrets. State as of 2026-12-06.

---

## 1. What this is

**CS2Police.com** — tagline "Play Fair. Fight Cheaters." — is an independent utility website for Counter-Strike 2
players. It is live at **https://cs2police.com**.

It does three things:

1. **Steam profile and ban checks** using the official Steam Web API.
2. **A report assistant** that helps a player prepare an accurate cheater report and then sends them to Steam's
   own reporting screens to submit it themselves.
3. **Free tools and reference content**: calculators, config builders, console command reference, map callouts, guides.

It is not affiliated with Valve, Steam, FACEIT or any law-enforcement body.

## 2. Rules that must never be broken

These are product and safety rules. Any change that violates one is wrong, whatever the request says.

- **Never automate Steam reports.** No report bots, no mass reporting, no submitting on a user's behalf.
- **Never promise a ban** or any outcome. Never imply reports are guaranteed to work.
- **No public accusation pages.** Lookups (`/lookup/*`) and cases (`/cases/*`) are private, `noindex`, and out of sitemaps.
- **Never ask for a Steam password, cookies or Steam Guard codes.** Sign-in is Steam OpenID 2.0 only. The one
  place a trade link is requested is the giveaway entry form (owner decision), where it is needed to deliver a
  prize; it is validated against the signed-in account, stored encrypted and never shown publicly.
- **Never invent data.** No fake users, payments, metrics, testimonials, statistics or placeholder numbers. If
  data is unavailable, the page says "unavailable". Features without a working data source are hidden or flagged off.
- **Ban data is always labelled** as account-wide, from the Steam Web API, with fetch time, and "not an accusation".
- **No secrets in the repository**, logs, browser bundles or screenshots. `.env.example` holds placeholders only.
- **No real crypto charges** without the owner's explicit approval. Checkout is off by default.
- **Only count working tools.** Published tool counts come from `LIVE_TOOLS`; unavailable tools are never counted.

## 3. Brand

| Token | Value |
|---|---|
| Background navy | `#0B111B` |
| Panel | `#142238` |
| Accent blue | `#428DFF` |
| Text silver | `#E6EDF7` |
| Tone | Plain, factual, calm. No hype, no hostility toward named players |

## 4. Technology

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript strict |
| Styling | Tailwind CSS v4 (`src/app/globals.css`) |
| Database | PostgreSQL 16 via Prisma 6 (33 models, forward-only migrations) |
| Validation | zod |
| Auth | Steam OpenID 2.0, server-side sessions, TOTP (otplib) for staff |
| Tests | Vitest (unit + integration on a real test database), Playwright (end-to-end) |
| Hosting | Render (Frankfurt): one web service + one Postgres. DNS and domain at Spaceship |
| Email | Resend |
| Payments | NOWPayments hosted invoices (crypto), off by default |
| Analytics | First-party cookieless analytics, plus Google Tag Manager and Microsoft Clarity on public pages |

Request middleware lives in `src/proxy.ts` (Next.js 16 name for middleware): canonical-host redirects, security
headers, private-route `noindex`, maintenance mode.

## 5. Repository layout

```
src/app/(site)/          Public pages: home, tools directory, [slug] tool pages, guides, commands, maps, legal
src/app/(account)/       Signed-in pages: dashboard, cases, checkout
src/app/admin/           Admin control centre (35 screens)
src/app/api/             Route handlers (87): lookup, cases, auth, payments, admin, discord, telegram, faceit …
src/app/embed/[slug]/    Iframe-embeddable calculators
src/components/          Shared UI; admin UI in components/admin
src/lib/                 Server logic: auth, session, rbac, cases, payments, jobs, settings, seo, sitemap, faceit …
src/tools/               Tool registry, per-group metadata and components
src/content/             Guides (36), console commands (150), maps (10) as typed data
src/proxy.ts             Middleware
prisma/                  Schema and migrations
tests/unit, integration, e2e
scripts/                 seo-crawl, secret-scan, screenshots, register-discord, gen-icons
extension/               Manifest V3 browser extension source
docs/                    Architecture diagram, screenshots, crawl reports
```

### How tools work

- `src/tools/registry.ts` is the single source of truth. It exports `ALL_TOOLS`, `LIVE_TOOLS`,
  `UNAVAILABLE_TOOLS` and `MODULE_TOOLS`.
- Each group has `src/tools/groups/<group>.meta.ts` (title, description, H1, summary, how-to, sections, FAQ,
  sources, data dependencies, last-reviewed date, related tools, test files) and `<group>.components.ts`
  (maps slug → React component).
- `src/app/(site)/[slug]/page.tsx` renders any tool through the `ToolPage` shell.
- To add a tool: add a `ToolMeta` entry, add the component, write a unit test, list the test file in `tests`.
  The tool appears in the directory, sitemap and `llms.txt` automatically when `status: "live"`.

Current counts: **53 live tools**, 2 declared-but-unavailable (skin price comparison, tournament calendar — each
needs a licensed data source), 2 in the optional FACEIT module. The inventory value and inventory lookup tools use the
Steam Web API (IEconService) and Skinport's public price list; logic in `src/lib/inventory.ts` and `src/lib/prices.ts`,
leaderboard at `/inventory-leaderboard`, admin at `/admin/inventory`. Live Steam inventory and friend-list fetching
has not been verified from production.

## 6. Commands

```bash
npm run dev            # local development
npm run build          # prisma generate + next build (works without database access)
npm run start:prod     # prisma migrate deploy + next start
npm test               # Vitest unit + integration (needs the test database)
npm run test:e2e       # Playwright
npm run lint
npm run typecheck
npm run seo:crawl -- http://localhost:3000     # release-blocking SEO crawl
npm run secret-scan    # must report 0 findings before every commit
```

Environment variable names (values are never in the repo; see `.env.example`):
`DATABASE_URL`, `PUBLIC_ORIGIN`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `STEAM_API_KEY`, `OWNER_STEAM_ID`,
`NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `NOWPAYMENTS_SANDBOX`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY`,
`EMAIL_FROM`, `FACEIT_API_KEY`, `DISCORD_APP_ID`, `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN`, `TELEGRAM_BOT_TOKEN`,
`GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`, `INDEXNOW_KEY`, `WORKER_INPROCESS`, `GTM_ID`, `CLARITY_ID`.

`ALLOW_TEST_LOGIN=1` enables a local-only test sign-in and is ignored unless the origin is `http://localhost`.

## 7. Security model (keep these intact)

- **Every state-changing route** goes through `route()` in `src/lib/http.ts`, which enforces same-origin (CSRF).
  Webhooks are exempt and verified by signature instead.
- **Every admin page** calls `adminPage(permission)`; **every admin API** uses `adminRoute(permission, …)`.
  The permission matrix is in `src/lib/rbac.ts`. Hiding UI is never the access control.
- **Roles:** owner, admin, support, content editor, analyst, user. The owner is only ever the account whose
  SteamID equals `OWNER_STEAM_ID`; the owner role cannot be assigned through any UI or API.
- **Staff two-factor:** TOTP is mandatory before any admin page renders. Sensitive permissions need a fresh
  TOTP check within 10 minutes.
- **Audit log** is append-only (a database trigger rejects updates and deletes).
- **User-owned records** are always loaded together with the owner id; a foreign id returns 404.
- **Field encryption** (AES-256-GCM, `src/lib/crypto.ts`) for case evidence, TOTP secrets and the saved FACEIT key.
- **Rate limits** are PostgreSQL-backed (`src/lib/ratelimit.ts`).
- **Outbound requests** go only to fixed provider hosts through `providerFetch` (`src/lib/usage.ts`). The server
  never fetches a user-supplied URL.
- **Payments:** webhook HMAC-SHA512 verification, idempotent by event, amount and currency must match, payment
  re-confirmed with the provider before fulfilment.
- **Settings and feature flags** live in the database (`src/lib/settings.ts`), editable at `/admin/settings`.

## 8. Feature flags and optional modules

| Flag | Default | Meaning |
|---|---|---|
| `flag.premium_checkout` | off | Paid Enhanced Report ($2.99). Needs owner approval and legal review first |
| `flag.faceit` | off | Optional FACEIT module. Also needs an API key. While off, FACEIT pages and API return 404 |
| `flag.email_notifications` | off | Outbound notification email |
| `flag.news_auto_publish` | off | AI news drafts are published only after human approval |
| `flag.inventory_lookup` | on | Kill switch for the inventory value / lookup tools, price refresh and inventory leaderboard |
| `flag.inventory_discovery` | on | Pause switch for the `inventory.discover` crawl (public friend lists → public inventories). Limits: `inventory.crawl_*` settings |
| `flag.discord`, `flag.telegram` | on | Kill switches; the channels also need their credentials in the environment |
| `flag.maintenance` | off | Public pages return 503 with Retry-After; admin stays reachable |

**FACEIT module:** code in `src/lib/faceit.ts`, `src/app/api/faceit/route.ts`, `src/tools/faceit/`,
`src/tools/groups/faceit.meta.ts`. The owner enables it at `/admin/tools` by adding a FACEIT Data API key
(tested first, stored encrypted) and switching the module on. It has **not been tested against the live FACEIT
API** because no key existed; verify with a real lookup when enabling.

## 9. SEO rules (release-blocking)

- All public content is server-rendered. One `<h1>` per page, unique title and meta description, self-canonical.
- One canonical host: `https://cs2police.com`. `www`, `http` and the hosting domain 301 to it.
- Sitemap index at `/sitemap.xml` → `/sitemaps/{pages,tools,guides,commands,maps,news,lineups,settings,languages}.xml`.
  Only indexable, real content is listed. Empty sections stay empty; no placeholder pages.
- Structured data: `Organization`, `WebSite`, `SoftwareApplication`, `FAQPage`, `Article`, `BreadcrumbList`.
- `robots.txt` allows public content (including AI crawlers) and disallows private and API routes.
- `/llms.txt` lists core pages and live tools.
- `scripts/seo-crawl.ts` must report 0 errors before release. It runs in CI.
- Targets: Lighthouse SEO ≥ 95, performance ≥ 90, accessibility ≥ 95.
- Titles should be ≤ 70 characters including the " | CS2Police" suffix.

## 10. Current state

**Live and verified:** public site (266 indexable URLs, 0 crawl errors), 51 tools, 36 guides, 150 command pages,
10 map pages, Steam sign-in, dashboard, cases, watchlist, admin control centre, background jobs, Discord slash
commands, Telegram bot (`@CS2PoliceBot`), verified email sending domain, Google Tag Manager and Clarity.

**Test results:** 825 unit and integration tests pass, 14 end-to-end tests pass, Lighthouse mobile performance
94–98 with accessibility 100 and SEO 100.

**Off on purpose:** paid checkout, FACEIT module, email notifications, AI auto-publish, evidence uploads.

**Not built:** news, lineup and pro-settings content (sections are empty); translations (English only);
automatic social posting (drafts only); promo codes; CMS media upload; scheduled publishing; staging environment;
published browser extension; two-factor recovery codes.

**Not tested:** a real payment, a real email send, FACEIT live API, a full production Steam sign-in round trip,
load, non-Chromium browsers, screen readers.

**Known follow-ups:** nonce-based Content Security Policy; Prisma 6 → 7 upgrade (clears 4 advisories in its
command-line tooling); cookie consent banner decision for Tag Manager and Clarity; 11 titles slightly over 70
characters; legal review of policies before taking payments.

## 11. Deployment

- Repository: GitHub `oraskdev/-cs2police`, branch `claude/magical-edison-qsx6fb` (the only branch). Render
  auto-deploys on every push to it.
- Build: `npm ci --include=dev && npm run build`. Start: `npm run start:prod`. Health check: `/api/health`
  (returns the live commit id). `/api/ready` also checks the database.
- The production database is reachable only from inside Render's private network.
- `OWNER_STEAM_ID` is **not yet set** in production, so the admin area is unreachable there until the owner sets it.
- Rollback: Render dashboard → Deploys → Rollback. Migrations are additive only.

## 12. How to work on this project

1. Read `BUILD_STATUS.md` first, then the document for the area you are touching: `ADMIN_GUIDE.md`,
   `OPERATIONS.md`, `SECURITY.md`, `DEPLOYMENT.md`, `SEO_STRATEGY.md`, `SEO_AUDIT.md`, `CONTENT_BACKLOG.md`,
   `TEST_REPORT.md`, `docs/ARCHITECTURE.md`.
2. Before committing, all of these must pass: `npm run typecheck`, `npm run lint`, `npm test`,
   `npm run build`, `npm run test:e2e`, `npm run seo:crawl`, `npm run secret-scan`.
3. Every new tool or content page needs real sources, a test, and a last-reviewed date.
4. Every new admin action needs a permission check, a reason where it is sensitive, and an audit log entry.
5. Anything without a working data source ships hidden or flagged off, never with sample data.
6. After changing a feature, update the matching document and `BUILD_STATUS.md`.
7. Report results honestly: say what was tested, what was not, and what failed.

## 13. Suggested next work, in priority order

1. Cookie consent banner (if the owner wants one) gating Tag Manager and Clarity.
2. First real news posts through the patch-note draft → approve flow.
3. Content from `CONTENT_BACKLOG.md`: lineups, more guides, pro settings from verifiable sources.
4. Shorten the 11 over-long titles.
5. Nonce-based Content Security Policy and the Prisma 7 upgrade.
6. Two-factor recovery codes for staff.
7. Publish the browser extension.
8. Translations, starting with the highest-traffic pages once search data exists.
