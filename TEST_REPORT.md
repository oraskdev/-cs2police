# Test report

Date of this run: 2026-12-06. Every number below was produced by the command shown, on the commit that is live.
Nothing here is estimated. Where something was not tested, it is listed under "Not tested".

## Summary

| Check | Command | Result |
|---|---|---|
| Unit + integration tests | `npm test` (Vitest, real PostgreSQL test database) | **825 passed, 0 failed**, 45 files |
| End-to-end tests | `npx playwright test` (Chromium, production build, local) | **14 passed, 0 failed** |
| Typecheck | `npx tsc --noEmit` | 0 errors |
| Lint | `npm run lint` | 0 errors, 5 warnings (intentional full-page navigations after sign-in/out) |
| Secret scan | `npm run secret-scan` | 0 findings in 591 files |
| Production build | `npm run build` | succeeds, also without database access |
| SEO crawl, local | `npx tsx scripts/seo-crawl.ts http://localhost:3000` | 266 URLs, **0 errors**, 12 warnings |
| SEO crawl, production | `npx tsx scripts/seo-crawl.ts https://cs2police.com` | 266 URLs, **0 errors**, 11 warnings, 0 retries (`docs/reports/seo-crawl-production.json`) |
| Mobile layout sweep | Playwright, all 266 public URLs at 360 px | no horizontal overflow, no console errors |
| Screenshot set | `node scripts/screenshots.mjs` | 61 images in `docs/screenshots/`, no overflow at 360/390/768/1024/1440 |

The crawl warnings are titles of 71–73 characters (target ≤ 70): guide and console-command titles listed in
`SEO_AUDIT.md`. The local run predates the homepage title fix, which removed the twelfth.

## Lighthouse (production, https://cs2police.com)

Lighthouse 12, headless Chromium, default mobile throttling unless marked desktop. The Google Tag Manager and
Microsoft Clarity scripts were blocked during these runs so the tests did not create fake visitor sessions; real
visitors load them, which will cost some performance (see "Not tested").

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` mobile | 97 (second run 98) | 100 | 100 | 100 | 2.1 s | 0 | 150 ms |
| `/` desktop | 99 | 100 | 100 | 100 | 0.9 s | 0 | 10 ms |
| `/vac-ban-checker` mobile | 94 | 100 | 100 | 100 | 2.1 s | 0 | 240 ms |
| `/vac-ban-checker` desktop | 100 | 100 | 100 | 100 | 0.6 s | 0 | 0 ms |
| `/report-cs2-player` mobile | 98 | 100 | 100 | 100 | 2.1 s | 0 | 100 ms |
| `/tools` mobile | 98 | 100 | 100 | 100 | 2.1 s | 0 | 120 ms |
| `/cs2-sensitivity-converter` mobile | 95 | 100 | 100 | 100 | 2.2 s | 0 | 200 ms |
| `/commands` mobile | 97 | 100 | 100 | 100 | 2.2 s | 0 | 130 ms |
| `/guides/cs2-utility-basics` mobile | 95 | 100 | 100 | 100 | 2.8 s | 0 | 70 ms |

Targets (SEO ≥ 95, performance ≥ 90, accessibility ≥ 95) are met on every page measured. The first mobile run of
the homepage scored 87: the hero text faded in from invisible, which delayed Largest Contentful Paint to 3.2 s.
The animation now moves the text without hiding it, and the figures above are after that fix.

## Production smoke checks (2026-12-06, against the live site)

| Check | Result |
|---|---|
| `http://cs2police.com/` | 301 → `https://cs2police.com/` |
| `https://www.cs2police.com/tools` | 301 → `https://cs2police.com/tools` |
| `https://cs2police.onrender.com/` | 301 → `https://cs2police.com/` |
| `/Tools` (upper case), `/tools/` (trailing slash) | 301 / 308 → `/tools` |
| `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/indexnow-key.txt`, `/api/ready` | 200 |
| Unknown URL | 404 |
| `/admin`, `/dashboard` signed out | 307 → `/signin` |
| `/api/auth/test-login` | 404 (cannot be enabled on the deployed origin) |
| `/api/auth/steam/login` | 302 → `steamcommunity.com/openid/login` |
| Security headers on `/` | CSP, HSTS (2 years, preload), `nosniff`, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy present; no `X-Powered-By` |
| `/lookup/<id>` | 200 with `X-Robots-Tag: noindex, nofollow, noarchive` |
| Steam lookup `POST /api/lookup` | 200 with live Steam Web API data |
| Cross-site `POST /api/lookup` (foreign `Origin`) | 403 `csrf` |
| Forged NOWPayments webhook | 401 `rejected_bad_signature` |
| Unsigned Discord interaction / Telegram update | 401 / 403 |
| Discord endpoint registration | accepted by Discord (signed PING verified); 4 slash commands registered |
| FACEIT pages and API while the module is off | `/faceit-stats` 404, `/faceit-profile-finder` 404, absent from sitemap and directory |
| Third-party tags, real browser | GTM + Clarity requested on `/` and `/vac-ban-checker`; **not** requested on `/signin`, `/lookup/*`, `/embed/*`, or when Global Privacy Control is on |
| TLS | valid certificates for apex and `www`; both custom domains verified at the host |
| Email domain | DKIM and SPF verified at Resend |

## What the automated tests cover

- **Tools (unit):** every calculator and builder against hand-checked values (sensitivity, cm/360, eDPI, zoom,
  crosshair codes, viewmodel, binds, autoexec, launch options, economy, bomb timer, trade-up, and others), the
  150-command dataset, guide structure, and registry rules (unique slugs, title/description limits, sources).
- **Core (integration, real database):** Steam ID parsing; Steam OpenID validation (state, nonce replay,
  `claimed_id`, signed fields); sessions; CSRF; rate limits; field encryption; case creation with anti-abuse limits;
  object-level authorization (a foreign case id returns 404); the audit log's database-level immutability.
- **Payments:** webhook signature, replay/idempotency, amount and currency mismatch, under- and over-payment,
  monotonic status, provider re-confirmation before fulfilment, refund and entitlement revocation. All against a
  mocked provider; see "Not tested".
- **Admin:** the role matrix for every permission, mandatory TOTP and re-authentication for sensitive actions,
  owner role not assignable, users, staff, support, cases, abuse, finance, content, analytics, jobs, settings.
- **FACEIT module:** off without a key (no pages, no outbound call), response mapping never invents values.
- **End-to-end:** homepage, tool use, report flow, sign-in, dashboard, account isolation between two users,
  checkout honestly unavailable, forged webhook rejected, admin two-factor gate and every admin module loading,
  non-staff denied both admin pages and admin APIs.

## Dependency audit

`npm audit --omit=dev`: 4 high-severity advisories, all in `deepmerge-ts` and `effect`, which are dependencies of the
Prisma command-line tool (`@prisma/config`). They are used when migrations run at start-up, not to handle web
requests, and neither receives user input. The fix is a major Prisma upgrade (6 → 7), which is a breaking change
and is listed in `BUILD_STATUS.md` as follow-up work.

## Not tested, or tested only in part

- **A real payment.** No production crypto charge was made (the specification forbids it without approval), and
  checkout is switched off. The whole payment path is tested against a mocked provider only.
- **FACEIT against the live API.** No key exists yet. The request and response shapes follow FACEIT's Data API v4
  as remembered; FACEIT's documentation site refused automated access, so they were not re-checked. Verify with a
  real lookup when the key is added (steps in `ADMIN_GUIDE.md`).
- **The production admin area.** `OWNER_STEAM_ID` is not set in production, so nobody can sign in as owner there
  yet. Admin was tested locally and end-to-end against a production build.
- **A complete Steam sign-in in production.** The redirect to Steam was verified; the return leg needs a real
  Steam account and was tested locally with simulated Steam responses.
- **Email delivery.** The sending domain is verified, but notifications are switched off and no real message was sent.
- **Performance with analytics tags loaded**, and performance under load. No load test was run.
- **Screen readers and manual keyboard-only review.** Accessibility evidence is Lighthouse (100) plus automated
  checks; no assisted-technology session was run.
- **Browsers other than Chromium.**
- **Source checks for some reference content.** A few cited pages blocked automated access (a community wiki,
  a console-variable database, one hardware vendor page), so those citations were not re-read. Some launch options
  and three sensitivity conversions (PUBG, Apex Legends, zoom-FOV handling) rest on community-documented values.
- **External penetration test, legal review.** Not done.

## Test data

Local test sign-ins use synthetic SteamID64 values. Steam IDs are public, so the local "profile result" and admin
screenshots show the public persona name Steam returns for that ID. No private data, password, token or
authenticator secret appears in any screenshot.
