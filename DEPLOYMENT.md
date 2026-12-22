# Deployment

Production runs on Render (Frankfurt) with the domain and DNS at Spaceship. This file records exactly what is
deployed, how it was set up, and how to repeat or change it. Runbooks for day-to-day operation are in
`OPERATIONS.md`.

## What is running

| Piece | Where | Notes |
|---|---|---|
| Web app + worker | Render web service `cs2police` (`srv-dcalvph7lnhs73c12ht0`), plan **`1c-2g`**, region Frankfurt | Next.js server; the job worker runs in the same process (`WORKER_INPROCESS=1`) |
| Database | Render Postgres 16 `cs2police-db` (`dpg-dcali4h7lnhs73bvplig-a`), plan **`0.5c-1g`**, 1 GB disk | No external IP allow-list entries: reachable only from Render's private network |
| Domain | `cs2police.com`, registered at Spaceship for 1 year (registered 2026-12-06, **auto-renew off**, WHOIS privacy on) | Nameservers `launch1.spaceship.net`, `launch2.spaceship.net` |
| Email | Resend, sending domain `cs2police.com` (EU region) | Used only for opted-in notifications and support replies; `flag.email_notifications` is off by default |
| Source | GitHub `oraskdev/-cs2police`, branch `claude/magical-edison-qsx6fb` | Auto-deploy on push to that branch |

Staging: there is no separate staging service (budget). Pre-production verification is the CI pipeline plus a
local production build against a separate local database; production and local/test never share a database,
session secret or encryption key.

## Build and start

- Build command: `npm ci --include=dev && npm run build` (`prisma generate && next build`).
  The build does not need database access; pages that read the database fall back and revalidate at runtime.
- Start command: `npm run start:prod` → `prisma migrate deploy && next start -p $PORT`.
  Migrations are forward-only and run before the server accepts traffic.
- Health check path: `/api/health` (process liveness). `/api/ready` also checks the database.
- Node version: `NODE_VERSION=22.12.0`.

## Environment variables (names only — values live in Render, never in the repo)

Required: `DATABASE_URL` (Render **internal** connection string), `PUBLIC_ORIGIN=https://cs2police.com`,
`SESSION_SECRET`, `ENCRYPTION_KEY` (both generated with `openssl rand -hex 32`, unique to production),
`STEAM_API_KEY`.

Set in production: `RESEND_API_KEY`, `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `ANTHROPIC_API_KEY`,
`WORKER_INPROCESS=1`, `GTM_ID`, `CLARITY_ID`, `NODE_VERSION`, `NEXT_TELEMETRY_DISABLED=1`, `DISCORD_PUBLIC_KEY`,
`TELEGRAM_BOT_TOKEN`, `INDEXNOW_KEY`.

Super-administrator: `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` are set in Render. They create the
owner account once; the owner signs in at `/admin/login`, must replace the password immediately, then enrols an
authenticator. Verified in production on 2026-12-06 up to the forced password change. The variables are ignored
once the account exists and can be removed afterwards. `OWNER_STEAM_ID` (owner by Steam account) is optional and not set.

Never set in production: `ALLOW_TEST_LOGIN` (and it is ignored unless the origin is `http://localhost`).

Optional, off until supplied: `FACEIT_API_KEY` (the key can instead be added in the admin panel at
`/admin/tools`, where the FACEIT module is also switched on), `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` (search-engine ownership is already verified by DNS).
See `.env.example` for the full list with comments.

## DNS records at Spaceship

| Type | Name | Value | Purpose |
|---|---|---|---|
| A | `@` | `216.24.57.1` | Render load balancer (apex) |
| CNAME | `www` | `cs2police.onrender.com` | www → app (app 301s to the apex) |
| TXT | `@` | `google-site-verification=…` | Google Search Console ownership (added at the owner's request) |
| CNAME | `ec001398e1f1d4764988bc13f7dc5009` | `verify.bing.com` | Bing Webmaster ownership (added at the owner's request) |
| TXT | `resend._domainkey` | DKIM public key | Email signing (Resend) |
| MX | `send` | `feedback-smtp.eu-west-1.amazonses.com` (priority 10) | Bounce handling (Resend) |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | SPF for the sending subdomain |
| CNAME | `rsend` | `send.forge.rmta.net` | Resend tracking/return host |
| TXT | `_dmarc` | `v=DMARC1; p=quarantine; adkim=r; aspf=r` | DMARC policy |

There is no MX record for the apex: the domain does not receive mail. Contact goes through the on-site forms.

## Connected channels

- **Discord**: application `1579125530534355129`; four slash commands registered globally with
  `scripts/register-discord.ts`; interactions endpoint `https://cs2police.com/api/discord/interactions`
  (Ed25519-verified, replies are visible only to the person who ran the command).
- **Telegram**: `@CS2PoliceBot`; webhook `https://cs2police.com/api/telegram/webhook`, authenticated with a secret
  token derived from `SESSION_SECRET` (re-register the webhook if that secret is rotated; see `OPERATIONS.md`).
- **Email**: the Resend sending domain is verified (DKIM and SPF).
- **Search engines**: Google and Bing ownership records are in DNS; the sitemap to submit is
  `https://cs2police.com/sitemap.xml`.

## Canonical host, TLS and redirects

- Render issues and renews TLS certificates for `cs2police.com` and `www.cs2police.com` automatically.
- `src/proxy.ts` 301-redirects any other host (`www.`, `cs2police.onrender.com`) and plain HTTP to
  `https://cs2police.com`, lower-cases public paths, strips trailing slashes, and sends HSTS.
- Results of the production redirect and header checks are in `TEST_REPORT.md`.

## Deploying a change

1. Push to `claude/magical-edison-qsx6fb` (or change the service's branch to `main` once one exists).
2. CI (`.github/workflows/ci.yml`) runs secret scan, migrations, lint, typecheck, unit + integration tests,
   production build, SEO crawl and end-to-end tests.
3. Render builds and deploys automatically; a failed build or failed health check leaves the previous version
   serving.
4. Verify: `curl https://cs2police.com/api/health` shows the new commit id; run
   `CRAWL_CANONICAL=https://cs2police.com npx tsx scripts/seo-crawl.ts https://cs2police.com`.

## Rollback

Render dashboard → cs2police → Deploys → pick the last good deploy → **Rollback**. Database migrations are
additive; a rollback of code does not roll back the schema, so never ship a migration that drops or renames a
column the previous release still reads.

## Recreating from scratch

1. Create a Render Postgres 16 instance; leave the external allow-list empty.
2. Create a Render Node web service from the repository with the build/start commands above, health check
   `/api/health`, and the environment variables listed above (generate new `SESSION_SECRET`/`ENCRYPTION_KEY`
   only if there is no existing data to decrypt).
3. Add custom domains `cs2police.com` and `www.cs2police.com`; create the A and CNAME records.
4. Add the domain in Resend and create the DKIM/SPF/MX records it lists.
5. Nothing to configure for the payment webhook URL: each invoice is created with `ipn_callback_url` set to
   `https://cs2police.com/api/payments/nowpayments/ipn`. The IPN secret in NOWPayments must match `NOWPAYMENTS_IPN_SECRET`.
6. Set `OWNER_STEAM_ID`, sign in, enrol two-factor, review `/admin/settings`.

## Cost

| Item | Cost |
|---|---|
| Domain `cs2police.com`, 1 year | one-off, charged by Spaceship at registration (see the Spaceship order for the exact amount) |
| Render web service, 1 CPU and 2 GB RAM | $25 / month |
| Render Postgres, 0.5 CPU, 1 GB RAM and 1 GB storage | $19 compute + $0.30 storage / month |
| Resend, Steam Web API, NOWPayments account | $0 at current usage (NOWPayments takes a percentage per paid invoice) |
| Anthropic API | usage-based; only used for news drafts when Valve publishes notes |

The two Render instances and database storage total **$44.30/month** at [published rates](https://render.com/pricing)
on December 22, 2026. This excludes workspace charges, usage, taxes and third-party costs, including news
artwork and translations. The database compute upgrade added $13/month. Render prorates plan changes.
Check actual charges and configure spend alerts on the Render billing page.

## Search discovery

The in-process worker queues a scan of the canonical sitemaps for three minutes after each new release and hourly through `seo.indexnow`. The first run records a baseline without submitting the historical catalog. Page and component signatures are generated by `scripts/page-revisions.ts` at build time. Include a per-row revision in `src/lib/sitemap.ts` for changing data and content that lives outside the template.

Watch `Search discovery` in Render and the SEO jobs in `/admin/jobs`. The worker submits changed, currently eligible URLs to IndexNow and queues the sitemap index and affected maps for Search Console. A daily Google job remains as a fallback. Acknowledgment is separate from a search engine choosing to index or display a result. Google URL Inspection reports the last known status of the homepage and tools on release. The immediate live audit checks both and up to 60 changed URLs. Larger batches remain eligible for the regular rotating checks. Review any failures under `/admin/seo` and retry failed jobs in the jobs panel.

### Daily news translation review

Starting with 2026-12-21, importing a daily edition or numbered supplement and finishing a translation both schedule independent automated copy editing using the existing server OpenAI connection. This adds usage-based review costs. The original source and draft remain intact. Each distinct source/draft pair has one database record and bounded retries. Staff decisions in the translations panel take precedence. An automated approval keeps the machine label. Pending, stale and held copies have no automatic search approval.

Check Render for `Editorial reviews queued`, `Editorial review HELD`, `Search discovery Google` and `News inspection`. To repair a held copy, verify the source, publish a corrected dictionary entry using the news localization workflow and deploy. The new draft hash triggers review. Do not mark automated translations human-reviewed. Once the queue drains, run `NODE_USE_ENV_PROXY=1 npx tsx scripts/check-news-languages.ts YYYY-MM-DD --require-reviewed`. The languages sitemap splits every 10,000 URLs. The discovery worker submits changed maps and schedules Google status checks for a sample, then batches of up to 25 after 48 hours (first 450 changed news translations per scan). Larger batches remain in the regular rotation.
