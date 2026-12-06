# Security

CS2Police handles Steam identities, private report cases and payment records. This document describes the
controls that are implemented in the code, where they live, and how they are tested. Test evidence is in
`TEST_REPORT.md`.

## Reporting a vulnerability

Use the form linked from `/security` (or `/contact`, category "Security"). Please include steps to reproduce. Do not test
against other users' accounts or data. We acknowledge reports within 72 hours.

## Product safety rules (enforced in code, not only policy)

| Rule | Where |
|---|---|
| Reports are never submitted automatically. The product only prepares a private case and deep-links to Steam's own reporting UI. | `src/tools/steam/ReportAssistant.tsx`, `src/tools/steam/SubmitSteps.tsx` |
| No Steam password, cookie or Guard code is ever requested. Sign-in is Steam OpenID 2.0 only. A trade link is requested only on the giveaway entry form, to deliver a prize: it must match the signed-in account, is stored encrypted, is revealed to staff only through an audited action, and is erased 90 days after the giveaway ends. | `src/lib/steam/openid.ts`, `src/lib/giveaway.ts` |
| No public accusation pages. `/lookup/*` and `/cases/*` are `noindex`, excluded from sitemaps, and sent with `X-Robots-Tag: noindex, nofollow, noarchive`. | `src/proxy.ts`, `src/lib/seo.ts` |
| Ban data is always labelled as account-wide, sourced from the Steam Web API, with fetch time, and "not an accusation". | `src/tools/steam/ProfileCard.tsx` |
| No ban promises. Copy and the Discord/extension surfaces state that no outcome is guaranteed. | content + `src/lib/distribution.ts` |
| Anti-abuse: self-report block, daily case cap (default 10), per-target de-duplication (7 days), per-user restriction, targeting-campaign signal for staff. | `src/lib/cases.ts` |

## Authentication and sessions

- **Steam OpenID 2.0** (`src/lib/steam/openid.ts`): signed state cookie (HMAC, 10-minute lifetime) bound to the
  `return_to` URL; exact `return_to` origin+path match; `claimed_id` must match
  `https://steamcommunity.com/openid/id/<SteamID64>` exactly and equal `identity`; all security-relevant fields
  must be covered by `openid.signed`; response nonce must be fresh (±5 min) and is stored for single use;
  the assertion is then verified directly with Steam (`check_authentication`). Only the SteamID is trusted.
- **Sessions** (`src/lib/session.ts`): 256-bit random token; only its SHA-256 hash is stored. Cookie
  `cs2p_session` is `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS, path `/`. Sessions are rotated at login,
  expire server-side, and can be revoked per session or per user (admin "force logout", role change, suspension).
- **Open redirects**: `next` is restricted to same-site relative paths (`safeNext`).
- **Test login** (`/api/auth/test-login`): returns 404 unless `ALLOW_TEST_LOGIN=1` **and** `PUBLIC_ORIGIN` is
  `http://localhost…`. It cannot be enabled on the deployed HTTPS origin.

## Authorization

- Role matrix in `src/lib/rbac.ts` (owner, admin, support, content editor, analyst, user). Every admin page calls
  `adminPage(permission)` and every admin API uses `adminRoute(permission, …)`; UI hiding is never the control.
- **Super-administrator**: one protected owner account signs in with email and password at `/admin/login`
  (`src/lib/superadmin.ts`). It is created once from `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`, which
  are ignored afterwards. Passwords are hashed with Argon2id (19 MiB, 2 iterations); the initial password must be
  replaced at first sign-in before any admin page or admin API responds. Sign-in failures are indistinguishable
  and rate limited per email and per address. Password reset uses a single-use, 30-minute emailed token stored
  only as a hash, never reveals whether an address exists, and does not bypass the second factor. A database
  trigger and a partial unique index guarantee the account cannot be deleted, suspended, demoted or duplicated.
- **Owner by Steam (second route)**: the account whose SteamID equals `OWNER_STEAM_ID` becomes owner, at sign-in.
  There is no UI or API path to create a second owner. Role changes require owner, a reason, and fresh MFA.
- **Admin MFA (optional since 2026-12-06, owner decision)**: staff may enrol TOTP (independent of Steam Guard) at
  `/admin/account`. It is no longer required: an account that has not enrolled is protected by its sign-in only,
  which is weaker and not recommended for the owner. For accounts that have enrolled, every session must pass it. Sensitive
  permissions (`SENSITIVE` in `rbac.ts`: role assignment, deletion, export, bulk actions, entitlements, finance,
  settings, audit export, staff management) additionally require a TOTP re-check within the last 10 minutes
  (enrolled accounts only).
  TOTP secrets are stored encrypted (AES-256-GCM). TOTP attempts are limited to 8 per 10 minutes per user.
  Ten single-use recovery codes are issued at enrolment (stored as hashes, regenerated at `/admin/account`).
  With no codes left, staff are reset by the owner; the super-administrator by a database operator (`OPERATIONS.md`).
- **Object-level authorization (IDOR)**: user-owned records are always loaded together with the owner id
  (`getOwnCase`, watchlist, orders). A foreign id returns 404, not 403.

## Request hardening

- **CSRF**: every state-changing route runs through `route()` (`src/lib/http.ts`), which rejects requests whose
  `Origin`/`Sec-Fetch-Site` is not same-origin. Webhooks are exempt and authenticated by signature instead.
- **Input validation**: all bodies are parsed with zod schemas with explicit length limits. Steam inputs are
  parsed by a strict allow-list parser; only `steamcommunity.com` URLs are accepted.
- **SSRF**: the server never fetches user-supplied URLs. Outbound calls go only to fixed provider hosts
  (`providerFetch` in `src/lib/usage.ts`), with timeouts, bounded retries and a circuit breaker. The OpenID
  verifier uses `redirect: "error"`.
- **Rate limits** (`src/lib/ratelimit.ts`, PostgreSQL-backed, atomic): lookups per IP hash (default 20/min),
  case creation per user, login starts, support/abuse forms, 404 beacons, email verification, MFA attempts.
- **Headers** (`src/proxy.ts`): Content-Security-Policy (`default-src 'self'`, `frame-ancestors 'none'` except
  the explicit `/embed/*` calculators, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` + Steam
  OpenID), HSTS (2 years, includeSubDomains, preload), `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`.
  CSP currently allows inline scripts (`'unsafe-inline'`) because Next.js streams inline bootstrap data; all
  user-controlled content is escaped by React and CMS Markdown is sanitised server-side (`sanitize-html`
  allow-list in `src/lib/content.ts`). Moving to nonce-based CSP is listed in `BUILD_STATUS.md`.
- **Output encoding**: no `dangerouslySetInnerHTML` with unsanitised input; JSON-LD is serialised with `<`
  escaped (`src/components/JsonLd.tsx`); CSV exports neutralise formula injection (`toCsv`).

## Data protection

- **Encryption at rest (application level)**: case evidence and TOTP secrets are encrypted with
  AES-256-GCM using `ENCRYPTION_KEY` (`src/lib/crypto.ts`). The database and backups are additionally encrypted
  by the host. Optional notification emails are stored in plain text in the database (needed for delivery)
  and are redacted from audit records and exports for non-privileged staff.
- **Uploads are disabled.** Evidence is text only (max 4,000 characters). File upload stays off until malware
  scanning and private object storage exist.
- **Analytics are cookieless**: visitor identity is a daily-rotating HMAC of IP + user agent; raw IPs are never
  stored; Do-Not-Track and Global Privacy Control are honoured (`src/lib/analytics.ts`).
- **Retention** (admin-configurable, enforced by the `retention.cleanup` job): evidence 90 days, archived cases
  365 days, page views 400 days, Steam profile cache 15 minutes, expired sessions/nonces/rate-limit rows purged.
- **Account deletion and export** are available to users from the dashboard and to staff with audit.
- **Audit log** is append-only: a database trigger rejects `UPDATE` and `DELETE` on `AuditLog`
  (`prisma/migrations/20261206130000_audit_immutable`). Sensitive keys are redacted before writing.
- **Logs** never contain secrets, session tokens, evidence text or full webhook payloads (`redact`).

## Payments

- NOWPayments hosted invoices only; no card or wallet data touches this application.
- Webhook (`/api/payments/nowpayments/ipn`): HMAC-SHA512 signature over the key-sorted JSON body, compared in
  constant time; idempotent by event key (replays are ignored); order id, USD amount and pay currency must match
  the stored order; status transitions are monotonic; before fulfilment the payment is **re-confirmed directly
  with the provider API**. Under-payment, over-payment, expiry and mismatches are routed to manual reconciliation.
- Checkout is behind `flag.premium_checkout`, default **off**. No production charge can be created until the
  owner enables it (see `BUILD_STATUS.md` → owner approvals).

## Secrets

- All secrets come from environment variables (`src/lib/env.ts`); `.env.example` holds placeholders only.
- `npm run secret-scan` (CI, release-blocking) fails on credential patterns or a committed `.env`.
- No secret is exposed to the browser: there are no `NEXT_PUBLIC_*` secrets, and the Steam Web API key is used
  server-side for public lookups only.
- Production and local/test use different databases and different generated `SESSION_SECRET`/`ENCRYPTION_KEY`.
  Tests run only against the synthetic `cs2police_test` database (`tests/setup.ts`).
- The production database accepts connections only from inside the hosting private network (empty external
  IP allow-list).

## Dependency and supply chain

- `package-lock.json` is committed; CI uses `npm ci`. `npm audit` results are recorded in `TEST_REPORT.md`.
- GitHub Actions workflow has `permissions: contents: read` only.

## Known limitations

See the "Security follow-ups" section of `BUILD_STATUS.md` for the current list (nonce-based CSP, external
penetration test, WAF/CDN in front of the origin, off-site backup copy).

