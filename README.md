# CS2Police

CS2Police.com is an independent Counter-Strike 2 community toolkit. It is one Next.js application backed by one
PostgreSQL database.

![Architecture](docs/architecture.svg)

## What it is

- **Steam profile and ban checks.** Public Steam Web API data (profile, VAC and game bans) with the fetch time shown.
  Lookup pages are `noindex`.
- **Private report preparation.** A signed-in user prepares a private case file (reason, optional text evidence,
  match context) and is then sent to Steam's own reporting UI to submit it themselves.
- **51 free tools** in six groups (Steam, sensitivity, config, gameplay, practice, data). Every tool page is rendered
  from one registry; the home page counts live tools from that registry.
- **Guides, a console command reference, map pages and news** drafted from official Valve posts.
- **Optional paid "Enhanced Report"** (one-time, crypto via NOWPayments hosted invoices). The checkout flag is
  **off by default**.
- **An admin control centre** at `/admin` with role-based access, mandatory TOTP and an append-only audit log.
- **Distribution surfaces:** installable PWA, iframe embeds under `/embed`, an RSS feed, a Manifest V3 browser
  extension in `extension/`, a Discord app (slash commands) and a Telegram bot (`@CS2PoliceBot`), both live in production.
- **An optional FACEIT module** that is invisible (pages answer 404) until an API key is added and the module is
  switched on at `/admin/tools`.

## What it is not

- It **never automates Steam reports**. Nothing is submitted to Steam on a user's behalf; the user submits their own
  report in Steam.
- It **never promises bans** or any other outcome. Ban data is shown as what Steam publishes, account-wide, with no
  game or reason, and is labelled "not an accusation".
- It has **no public accusation pages**. Cases are private to the reporter; `/lookup/*` and `/cases/*` are `noindex`,
  excluded from sitemaps and sent with `X-Robots-Tag: noindex, nofollow, noarchive`.
- It never asks for a Steam password, cookie, Steam Guard code or trade link. Sign-in is Steam OpenID only.
- It is not affiliated with Valve, Steam or any law-enforcement body.
- No cheats, no live competitive assistance, no gambling.

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript (strict) |
| Styling | Tailwind CSS v4 (tokens in `src/app/globals.css`) |
| Database | PostgreSQL 16 with Prisma 6 |
| Validation | zod |
| Background jobs | Postgres-backed queue, run in-process (`WORKER_INPROCESS=1`) or as `npm run worker` |
| Tests | Vitest (unit and integration), Playwright (end-to-end) |
| Runtime | Node.js 22 or newer |
| Hosting | Render (Frankfurt): web service `cs2police` and Postgres `cs2police-db` |

External providers: Steam OpenID and Steam Web API, NOWPayments, Resend (email), the Anthropic API (news drafts,
model chosen by the `AI_MODEL` env var), and — on public pages only — the owner's Google tag and Microsoft Clarity
when `GTM_ID` / `CLARITY_ID` are set.

## Repository layout

```
src/app/(site)/        public pages; [slug]/ renders every tool from the registry
src/app/(account)/     signed-in pages: dashboard, cases, checkout (always noindex)
src/app/admin/         admin control centre (always noindex, RBAC + TOTP)
src/app/api/           route handlers, including /api/admin/*, webhooks, /api/health and /api/ready
src/app/embed/         iframe-embeddable calculators
src/lib/               server libraries: db, env, session, rbac, settings, audit, ratelimit, steam/, payments/, jobs/, admin/
src/components/        shared UI; components/admin/ holds the admin shell and widgets
src/tools/             tool registry (types.ts, registry.ts, groups/*.meta.ts + *.components.ts) and implementations
src/content/           editorial data as typed modules: guides, commands, maps
src/proxy.ts           security headers, canonical host, lowercase URLs, CMS redirects
src/instrumentation.ts starts the in-process worker when WORKER_INPROCESS=1
worker/index.ts        standalone worker entry point
prisma/                schema.prisma and migrations
extension/             Manifest V3 browser extension (activeTab only)
scripts/               seo-crawl.ts, secret-scan.ts, gen-icons.mjs, screenshots.mjs
tests/                 unit/, integration/, e2e/
docs/                  ARCHITECTURE.md, architecture.svg, seo-crawl-report.json
```

## Local setup

Prerequisites: Node.js 22+, PostgreSQL 16.

1. Create a database and user that match `.env.example` (or adjust `DATABASE_URL`):

   ```sql
   CREATE USER cs2 WITH PASSWORD 'cs2';
   CREATE DATABASE cs2police OWNER cs2;
   CREATE DATABASE cs2police_test OWNER cs2;  -- only needed for the tests
   ```

2. Copy the environment file and fill it in:

   ```bash
   cp .env.example .env
   ```

   | Variable | Needed for |
   |---|---|
   | `DATABASE_URL` | Always |
   | `PUBLIC_ORIGIN` | Always. `http://localhost:3000` locally |
   | `SESSION_SECRET`, `ENCRYPTION_KEY` | 32+ characters each (`openssl rand -base64 48`). Development falls back to built-in dev-only values; production refuses to start without them |
   | `STEAM_API_KEY` | Profile and ban lookups, vanity URL resolution, CS2 server status, watchlist polling |
   | `OWNER_STEAM_ID` | The SteamID64 that becomes `OWNER` when it signs in |
   | `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `NOWPAYMENTS_SANDBOX` | Paid checkout. Leave empty to keep it unavailable |
   | `ANTHROPIC_API_KEY`, `AI_MODEL` | AI news drafts. Without a key no draft job is queued |
   | `RESEND_API_KEY`, `EMAIL_FROM` | Email. Nothing is sent unless the key is set **and** `flag.email_notifications` is on |
   | `DISCORD_*`, `TELEGRAM_BOT_TOKEN` | Optional bot endpoints (also need their flags) |
   | `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`, `INDEXNOW_KEY` | Optional search-engine integration |
   | `GTM_ID`, `CLARITY_ID` | Optional third-party tags on public pages |
   | `WORKER_INPROCESS` | `1` runs the job worker inside the web process |

   Never commit `.env`. `.env.example` holds placeholders only.

3. Install, migrate, run:

   ```bash
   npm install
   npx prisma migrate deploy
   npm run dev
   ```

   The app is at <http://localhost:3000>. With `WORKER_INPROCESS=1` the job schedules are created on first start;
   otherwise run `npm run worker` in a second terminal.

4. To use the admin area locally, set `OWNER_STEAM_ID` to your own SteamID64, sign in with Steam, open `/admin` and
   enrol an authenticator app. See [ADMIN_GUIDE.md](ADMIN_GUIDE.md).

A synthetic login route (`/api/auth/test-login`) exists for automated tests. It answers 404 unless
`ALLOW_TEST_LOGIN=1` **and** `PUBLIC_ORIGIN` starts with `http://localhost`.

## npm scripts

| Script | Command | What it does |
|---|---|---|
| `npm run dev` | `next dev` | Development server with hot reload |
| `npm run build` | `prisma generate && next build` | Generates the Prisma client, then builds for production |
| `npm run start` | `next start -p ${PORT:-3000}` | Serves the production build (no migrations) |
| `npm run start:prod` | `prisma migrate deploy && next start -p ${PORT:-3000}` | Applies pending migrations, then serves. This is the production start command |
| `npm run worker` | `tsx worker/index.ts` | Standalone job worker (the same loop that runs in-process with `WORKER_INPROCESS=1`) |
| `npm run lint` | `eslint .` | Lint |
| `npm run typecheck` | `tsc --noEmit` | Type check |
| `npm test` | `vitest run` | Unit and integration tests (`tests/unit`, `tests/integration`) |
| `npm run test:e2e` | `playwright test` | End-to-end tests (`tests/e2e`) against a running app |
| `npm run db:migrate` | `prisma migrate deploy` | Apply pending migrations |
| `npm run db:dev` | `prisma migrate dev` | Create and apply a migration during development |
| `npm run seo:crawl` | `tsx scripts/seo-crawl.ts` | Release-blocking SEO crawl of a running app; writes `docs/seo-crawl-report.json` |
| `npm run secret-scan` | `tsx scripts/secret-scan.ts` | Fails on credential patterns or a committed `.env` |

## Adding a tool

Read these first:

1. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — product rules, the `ToolMeta` quality bar, UI and server conventions.
2. `src/tools/types.ts` — the `ToolMeta` shape.
3. `src/tools/registry.ts` — how groups are combined and how live tools are counted.
4. One group file, for example `src/tools/groups/steam.meta.ts` (and its `steam.components.ts`).

Then:

1. Put pure logic in `src/tools/<group>/<name>.logic.ts` (no React, no DOM) with a Vitest file in
   `tests/unit/<group>/<name>.test.ts`.
2. Put the client UI in `src/tools/<group>/<Name>.tsx` (`"use client"`, default export).
3. Add a `ToolMeta` entry to `src/tools/groups/<group>.meta.ts` and a `dynamic(() => import(...))` entry keyed by
   slug in `src/tools/groups/<group>.components.ts`.
4. The page appears at `/<slug>` with breadcrumbs, FAQ, JSON-LD, related tools and a sitemap entry.

A tool whose data source is missing must be `status: "unavailable"`: it is `noindex`, left out of sitemaps and not
counted. Never invent data.

## Testing

```bash
npm run typecheck
npm run lint
npm test                 # needs PostgreSQL; uses TEST_DATABASE_URL or the local cs2police_test database
npm run secret-scan

# End-to-end and SEO crawl need a built, running app:
npm run build && npm run start &
npm run seo:crawl        # optional argument: origin to crawl (default http://localhost:3000)
npx playwright install chromium
npm run test:e2e         # E2E_ORIGIN overrides the base URL
```

`tests/setup.ts` forces the test run onto the synthetic test database; tests never use production data.
CI (`.github/workflows/ci.yml`) runs, in order: secret scan, migrations, lint, typecheck, unit and integration tests,
build, SEO crawl and end-to-end tests against a Postgres 16 service container.

## Production

Hosted on Render in Frankfurt: one web service `cs2police` (build `npm ci --include=dev && npm run build`, start
`npm run start:prod`) and one Render Postgres 16 instance `cs2police-db` reachable only on the private network.
The domain is cs2police.com. Deployment steps are in [DEPLOYMENT.md](DEPLOYMENT.md); the runbook is in
[OPERATIONS.md](OPERATIONS.md).

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture diagram, code conventions, how to add a tool |
| [BUILD_STATUS.md](BUILD_STATUS.md) | What is shipped, what is pending, owner approvals |
| [SEO_STRATEGY.md](SEO_STRATEGY.md) | SEO strategy |
| [SEO_AUDIT.md](SEO_AUDIT.md) | SEO audit results |
| [CONTENT_BACKLOG.md](CONTENT_BACKLOG.md) | Planned content |
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | Guide to the admin control centre for the owner and staff |
| [SECURITY.md](SECURITY.md) | Security controls and how to report a vulnerability |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Deployment on Render, DNS, environment variables |
| [OPERATIONS.md](OPERATIONS.md) | Runbook: health checks, worker, incidents, backups, rotation |
| [TEST_REPORT.md](TEST_REPORT.md) | Test evidence |
| [extension/README.md](extension/README.md) | Browser extension |
