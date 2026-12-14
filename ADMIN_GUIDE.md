# Admin guide

A practical guide to the admin control centre at `/admin` for the site owner and staff. It describes what the
code does today. For incidents and maintenance see [OPERATIONS.md](OPERATIONS.md); for security controls see
[SECURITY.md](SECURITY.md); for deployment see [DEPLOYMENT.md](DEPLOYMENT.md).

Contents:

1. [Getting in](#1-getting-in)
2. [Roles and permissions](#2-roles-and-permissions)
3. [How every action works](#3-how-every-action-works)
4. [Modules](#4-modules)
5. [What is deliberately disabled](#5-what-is-deliberately-disabled)
6. [Turning on paid checkout](#6-turning-on-paid-checkout)
7. [Settings and feature flags](#7-settings-and-feature-flags)
8. [Refunds](#8-refunds)
9. [Abuse reports and removing a case](#9-abuse-reports-and-removing-a-case)
10. [Reading the audit log](#10-reading-the-audit-log)

---

## 1. Getting in

### Super-administrator (email and password)

The owner signs in at **`/admin/login`** with an email address and password. This account does not depend on Steam.

1. The account is created once, automatically, from two environment variables on the web service:
   `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` (12+ characters). Read the initial password in the
   hosting dashboard (Render → cs2police → Environment). After the account exists these variables are ignored;
   you can delete them.
2. Sign in at `/admin/login`. You are sent straight to **Set your own password**: nothing else in the admin area
   opens until the initial password is replaced (at least 12 characters, different from the initial one).
3. You are then sent to `/admin/mfa`. Scan the QR code with an authenticator app and enter the 6-digit code.
4. **Ten recovery codes** are shown once. Save them somewhere safe, away from the device with the authenticator.

Protection: this account always has the owner role. It cannot be deleted, suspended, restricted, demoted or have
its second factor reset by anyone else, and the database itself refuses those changes. Only one such account can exist.

**Forgot the password:** `/admin/forgot` emails a single-use link, valid 30 minutes, to the administrator
address. The authenticator code is still required afterwards. **Change it later:** `/admin/account` (the
**Security** button in the top bar). Changing or resetting the password signs out every other session.

Passwords are stored only as Argon2id hashes. Sign-in is limited to 6 attempts per email and 10 per network
address in 15 minutes.

### Owner by Steam account (optional, second route)

1. Set the environment variable `OWNER_STEAM_ID` to a SteamID64 (17 digits) on the web service and deploy.
2. Sign in with Steam on the site. When the SteamID that Steam verifies equals `OWNER_STEAM_ID`, the account is
   created as (or upgraded to) `OWNER`. The audit log records `owner.bootstrap`.
3. Open `/admin`; enrol the authenticator as above.

The secret and QR code are shown only while enrolment is incomplete. Once enabled they are never shown again.

### Staff

Staff do not get their own bootstrap. The person signs in with Steam once as a normal user; the owner then promotes
them at `/admin/staff` (see [Staff & roles](#staff--roles)). Promotion ends their sessions; at their next sign-in
they open `/admin` and enrol their own authenticator, exactly as above.

### Every sign-in

- Staff sessions last **12 hours** (normal users: 30 days).
- Each new session must pass a TOTP check at `/admin/mfa` before any admin page renders.
- Codes are limited to 8 attempts per 10 minutes per user. A wrong code is recorded as `mfa.failed`.
- Anonymous visitors to `/admin` are sent to `/admin/login` (password sign-in, with a link to Steam sign-in for staff). Signed-in non-staff get a 404; the admin area is not disclosed.
  Staff who open a page their role cannot use also get a 404.

### Lost authenticator

- **Use a recovery code.** On `/admin/mfa` choose "Lost your authenticator? Use a recovery code". Each of the ten
  codes works once. Create a fresh set at `/admin/account` (this cancels the old ones); the page shows how many
  are left.
- **Staff member with no codes left:** the owner opens `/admin/staff` and uses **Reset 2FA** on that person
  (reason and fresh authenticator code required). This clears their secret, ends all their sessions and records
  `staff.2fa_reset`. They enrol again at their next visit to `/admin`. Nobody can reset their own second factor.
- **Super-administrator with no authenticator and no codes left:** nobody in the application can reset this
  account. A database operator clears the second factor, after which the owner enrols again:

  ```sql
  UPDATE "User" SET "totpSecretEnc" = NULL, "totpEnabledAt" = NULL, "recoveryCodeHashes" = '{}' WHERE "isSuperAdmin";
  ```

  See [OPERATIONS.md](OPERATIONS.md#owner-lost-their-authenticator) for how to do this safely.

### Re-authentication for sensitive actions

Some permissions additionally require that you entered an authenticator code **within the last 10 minutes** on this
session. If not, the API answers `reauth_required`, the button shows a code prompt, and the action continues after
a correct code. The permissions are:

`roles.assign`, `users.delete`, `users.export`, `users.bulk`, `users.entitle`, `finance.manage`, `settings.write`,
`audit.export`, `staff.manage`.

---

## 2. Roles and permissions

Roles: `USER` (no admin access), `ANALYST`, `CONTENT_EDITOR`, `SUPPORT`, `ADMIN`, `OWNER`.
The matrix lives in `src/lib/rbac.ts` and is enforced on the server for every page and every API route; hiding a
button is never the control. "R" marks a permission that also needs the 10-minute re-authentication.

| Permission | Analyst | Content editor | Support | Admin | Owner | What it allows |
|---|:-:|:-:|:-:|:-:|:-:|---|
| `admin.access` | ✓ | ✓ | ✓ | ✓ | ✓ | Enter `/admin`, overview, search |
| `users.read` | | | ✓ | ✓ | ✓ | User list and user records |
| `users.read_aggregate` | ✓ | | ✓ | ✓ | ✓ | User metrics (aggregates only) |
| `users.moderate` | | | ✓ | ✓ | ✓ | Suspend, restrict, revoke sessions, notes, risk flags |
| `users.entitle` **R** | | | | ✓ | ✓ | Grant or revoke the premium entitlement |
| `users.export` **R** | | | | ✓ | ✓ | Export the user list (CSV) or one user's data (JSON) |
| `users.delete` **R** | | | | ✓ | ✓ | Delete and anonymise an account |
| `users.bulk` **R** | | | | ✓ | ✓ | Bulk actions on up to 100 users |
| `users.notify` | | | ✓ | ✓ | ✓ | Send a notice to a user |
| `roles.assign` **R** | | | | | ✓ | Change a user's role |
| `cases.read` | | | ✓ | ✓ | ✓ | Private case metadata and abuse reports |
| `cases.moderate` | | | ✓ | ✓ | ✓ | Reveal evidence, archive, remove, restrict the reporter, resolve abuse reports |
| `monitoring.read` | ✓ | | ✓ | ✓ | ✓ | Ban monitoring health |
| `finance.read` | | | | ✓ | ✓ | Finance, orders, webhooks |
| `finance.manage` **R** | | | | ✓ | ✓ | Re-check, reconciliation notes, refund workflow, order entitlements |
| `finance.export` | | | | ✓ | ✓ | Accounting CSV |
| `analytics.read` | ✓ | | | ✓ | ✓ | Analytics, SEO, growth |
| `analytics.export` | ✓ | | | ✓ | ✓ | Analytics CSV |
| `content.read` | | ✓ | | ✓ | ✓ | CMS, feed, redirects, media, social queue |
| `content.write` | | ✓ | | ✓ | ✓ | Create and edit content, redirects, feed moderation, edit social drafts |
| `content.publish` | | ✓ | | ✓ | ✓ | Publish and unpublish; approve or reject social drafts |
| `tools.manage` | | | | ✓ | ✓ | Tool registry overrides, cache clear, refresh |
| `jobs.read` | | | | ✓ | ✓ | Jobs and schedules |
| `jobs.manage` | | | | ✓ | ✓ | Pause, run now, edit schedules, retry or discard jobs, manual ban poll |
| `system.read` | | | | ✓ | ✓ | System health |
| `support.read` | | | ✓ | ✓ | ✓ | Support inbox |
| `support.reply` | | | ✓ | ✓ | ✓ | Reply, change status, assign |
| `settings.read` | | | | ✓ | ✓ | View settings and flags |
| `settings.write` **R** | | | | | ✓ | Change settings, flags, checkout switch and price |
| `audit.read` | | | | ✓ | ✓ | Audit log |
| `audit.export` **R** | | | | | ✓ | Audit log CSV |
| `staff.manage` **R** | | | | | ✓ | Staff page: promote, change role, reset 2FA |

Role rank, used for object-level checks: `USER` 0 · `ANALYST` 1 · `CONTENT_EDITOR` 1 · `SUPPORT` 2 · `ADMIN` 3 ·
`OWNER` 4.

Rules that apply on top of the matrix:

- Nobody except an `OWNER` can act on an account with an **equal or higher** role.
- Nobody can change their own role, reset their own 2FA, or suspend or delete themselves.
- The **last active `OWNER`** can never be demoted, suspended or deleted. An `OWNER` account cannot be deleted at
  all; it must be demoted first.
- Only active accounts can hold a staff role.

The sidebar only lists modules your role can open.

---

## 3. How every action works

Every button that changes something follows the same sequence:

1. **Confirm panel** explaining exactly what will happen.
2. **Reason** (where required): at least 5 characters, stored in the audit log.
3. **Authenticator prompt** if the permission is sensitive and your last code is older than 10 minutes.
4. **Result**, then the page refreshes.

Controls you cannot use are shown disabled with the reason (missing permission, wrong state, not implemented).
A value shown as "Unavailable" means the figure could not be read; it never means zero.

Every mutation writes an audit record with actor, role, action, subject, before/after values, reason and a hash of
the IP address. Sensitive keys (secret, token, password, TOTP, evidence, email) are redacted before the record is
written.

---

## 4. Modules

### Overview (`/admin`)

Permission: `admin.access`.

KPI cards for the areas your role can see (users, new users, live sessions, suspended users, open tickets, cases
prepared today, confirmed revenue for 30 days, pending orders, real-time visitors, content awaiting review,
dead-letter jobs, errors in the last 24 hours), a deployment and worker card, and a list of feature flags that are
off. Every card links to the underlying records. No actions.

### Search (`/admin/search`)

Permission: `admin.access`. Searches users, cases, orders and tickets, limited to the record types your role can
read. No actions.

### Users (`/admin/users`, `/admin/users/[id]`)

Permission: `users.read`.

The list filters by text, sign-up and activity dates, role, state, locale, country, premium, risk flag, channel
and more; filters live in the URL. Spend figures and the spend filter appear only for roles with `finance.read`.

The user record shows profile, consent and notification preferences (read-only), entitlements, sessions, risk
flags, cases, payment records, support history, internal notes, an activity timeline and the audit history for
that account.

| Action | Permission | Effect | Audit action |
|---|---|---|---|
| Suspend / Unsuspend | `users.moderate` | Suspending revokes every session at once; the user cannot sign in and is told to appeal via the contact page | `user.suspend`, `user.unsuspend` |
| Restrict / allow reporting | `users.moderate` | Stops (or re-allows) preparing new cases; existing cases are unchanged | `user.restrict_reporting`, `user.unrestrict_reporting` |
| Restrict / allow checkout | `users.moderate` | Stops (or re-allows) starting new orders | `user.restrict_checkout`, `user.unrestrict_checkout` |
| Revoke one session / all sessions | `users.moderate` | Signs the account out. On your own account the session in use is kept | `user.sessions_revoke` |
| Add note | `users.moderate` | Internal note, never shown to the user. Only the note id and length are audited | `user.note_add` |
| Add / resolve risk flag | `users.moderate` | Free-form lowercase flag visible to staff and filterable | `user.flag_add`, `user.flag_resolve` |
| Send notice | `users.notify` | Always creates an in-app notification. Email is attempted only if you ask for it, the address is verified, a Resend key is set and `flag.email_notifications` is on. The result shows the real delivery status | `user.notice` |
| Change role | `roles.assign` (R) | Changes the role and ends the user's sessions | `user.role_assign` |
| Grant premium | `users.entitle` (R) | Grants the Enhanced Report entitlement without payment, optionally tied to one of the user's cases | `entitlement.grant` |
| Revoke premium | `users.entitle` (R) | Revokes an entitlement; a linked case loses its Enhanced status and its extended monitoring | `entitlement.revoke` |
| Export user data (JSON) | `users.export` (R) | The user's own data. No secrets, TOTP material, IP hashes or evidence | `user.export` |
| Export list (CSV) | `users.export` (R) | Current filtered list, up to 5,000 rows. Email only when verified; spend only with `finance.read` | `users.export_csv` |
| Delete account | `users.delete` (R) | See below | `user.delete` |
| Bulk action | `users.bulk` (R) | Suspend, unsuspend, restrict reporting, revoke sessions or send a notice to up to 100 selected users. A preview first lists who is affected and who is skipped and why | `user.bulk` plus one record per user |

**Deleting an account** revokes its sessions, deletes its cases, watchlist, saved configs, notifications and email
verification rows, replaces the user's own ticket messages with a placeholder, removes the contact address from
tickets, revokes entitlements and anonymises the user row (state `DELETED`). Orders are kept for accounting. The
SteamID stays on the anonymised row so that signing in again cannot silently re-create the account.

There is no impersonation feature.

### User metrics (`/admin/users/metrics`)

Permission: `users.read_aggregate`. Sign-up and activity aggregates and weekly retention cohorts (an approximation
from last-activity timestamps, as the page states). Roles without `users.read` see aggregates without links to
individual users. No actions.

### Staff & roles (`/admin/staff`)

Permission: `staff.manage` (owner only, re-authentication required).

Shows the staff list with role and second-factor state, and recent privileged actions.

| Action | Effect | Audit action |
|---|---|---|
| Promote by SteamID | Gives an existing account a staff role. The person must have signed in once. Their sessions end | `user.role_assign` |
| Change role / demote to user | Same rules; sessions end | `user.role_assign` |
| Reset 2FA | Clears the second factor and ends sessions. Never on yourself | `staff.2fa_reset` |

The `OWNER` role is not in the role list and the API refuses it: the only way to become owner is the
`OWNER_STEAM_ID` configuration at sign-in.

### Support inbox (`/admin/support`, `/admin/support/[id]`)

Permission: `support.read` to view, `support.reply` to act.

Tickets from the contact page, including account appeals and refund tickets. Statuses: `OPEN`, `PENDING`,
`CLOSED`. Categories: general, account, appeal, payment, refund, privacy, security, press.

| Action | Effect | Audit action |
|---|---|---|
| Reply | Stored on the ticket and visible to the signed-in user. Email is attempted only if the ticket has an address; the reply shows `SENT`, `SKIPPED` or `FAILED`. Reply templates only pre-fill the box | `ticket.reply` |
| Change status | Open, pending or closed | `ticket.status` |
| Assign | To active staff who can reply to support | `ticket.assign` |

The ticket's email address is never displayed; the page only says whether one is on file.

### Private cases (`/admin/cases`, `/admin/cases/[id]`)

Permission: `cases.read` to view, `cases.moderate` to act.

Cases are a reporter's private preparation notes. The list shows metadata only and three **reporter-behaviour
signals** (cases by this reporter in 24 hours; distinct reporters of the same target in 24 hours and in 7 days).
The signals describe reporters, never the reported account.

Opening a case record is itself audited (`case.view`).

| Action | Effect | Audit action |
|---|---|---|
| Reveal evidence | Decrypts and shows the evidence text. A reason is mandatory and the audit record is written before anything is shown. Refused once the evidence is past its retention date | `case.evidence_view` |
| Archive / Unarchive | Archived cases are deleted after `retention.archived_case_days` | `case.archive`, `case.unarchive` |
| Remove abusive content | See [section 9](#9-abuse-reports-and-removing-a-case) | `case.remove` |
| Restore removed case | Makes the metadata visible to the reporter again; erased evidence does not come back | `case.restore` |
| Disable / re-enable reporting for the reporter | Same as the user restriction | `user.restrict_reporting`, `user.unrestrict_reporting` |
| Add risk flag | One of `report_abuse`, `possible_campaign`, `harassment`, `manual_review` | `user.risk_flag_add` |

There is no bulk case action, by design.

### Abuse reports (`/admin/abuse`, `/admin/abuse/[id]`)

Permission: `cases.read` to view, `cases.moderate` to act. See [section 9](#9-abuse-reports-and-removing-a-case).

### Ban monitoring (`/admin/monitoring`)

Permission: `monitoring.read`.

Health of the slow poll that re-reads public Steam ban records for watched accounts: watchlist size, overdue and
never-checked items, worker heartbeat, the poll schedule, recent poll runs, recently observed ban changes, and
notification delivery statistics including failures.

| Action | Permission | Effect | Audit action |
|---|---|---|---|
| Run poll now | `jobs.manage` | Queues one `watchlist.poll` job; at most one per minute. Disabled while jobs are paused or the worker heartbeat is stale | `job.enqueue` |

### Finance (`/admin/finance`, `/orders`, `/orders/[id]`, `/webhooks`)

Permission: `finance.read` to view; `finance.manage` (R) to act; `finance.export` for the CSV; `settings.write`
(owner, R) for the checkout switch and the price.

- **Overview:** confirmed revenue and pending value (never added together), refund-requested and refunded totals,
  conversion funnel, breakdowns by product, country and channel, provider call counts, the checkout switch and
  price, and the reconciliation queue. Amounts are USD list prices, not crypto settlement values.
- **Orders:** every order with its provider invoice and payment. **Staff cannot set a payment status by hand.**
  A status moves only when the provider confirms it (webhook or re-check) or through the refund workflow.
- **Webhooks:** every notification received from the provider, whether its signature was valid and what was done
  with it. Payloads are stored redacted.

| Action | Effect | Audit action |
|---|---|---|
| Re-check with provider | Asks NOWPayments for the payment's live state. Fulfils only if the provider reports `finished` and order id, price, currency and paid amount all match; a mismatch is flagged for reconciliation instead | `order.recheck`, and `order.reconcile_fulfil` on fulfilment |
| Add reconciliation note | Appends a timestamped staff note | `order.reconcile_note` |
| Mark reconciled (clear notes) | Removes the order from the reconciliation queue. The note text stays in the audit log. Status unchanged | `order.reconcile_cleared` |
| Refund workflow | See [section 8](#8-refunds) | `order.refund_requested`, `order.refund_request_cancelled`, `order.refund_recorded` |
| Grant / revoke entitlement | Staff grant without payment, or revocation. Does not change the payment status | `entitlement.grant`, `entitlement.revoke` |
| Replay-safe retry (webhook) | Does **not** re-apply the stored payload; it runs the same provider re-check. Never offered for events with an invalid signature | `order.recheck` |
| Export orders CSV | Accounting export for a date range, up to 50,000 rows. Internal ids only: no names, emails, SteamIDs or invoice URLs | `finance.export` |
| Turn checkout on / off | Owner only. See [section 6](#6-turning-on-paid-checkout) | `settings.update` |
| Change price | Owner only. 100–5000 US cents on this page. Applies to new orders only | `settings.update` |

Automatic records written by the payment code itself: `order.fulfilled` (payment confirmed) and `order.refunded`
(provider webhook reported a refund).

### Analytics (`/admin/analytics`, `/admin/analytics/[dimension]`)

Permission: `analytics.read`; `analytics.export` for CSV.

First-party, cookieless measurement from the site's own page-view and event tables: page views, visitors, sessions
(approximated with a 30-minute gap), real-time visitors (5-minute window), top pages, landing pages, referrers, UTM
campaigns, devices, locales, countries, tool usage and completion, a report funnel, a checkout funnel, errors and
404 paths. Bots and staff are excluded unless you include them. Visitor identifiers rotate daily, so unique
visitors are per-day figures summed over the range.

Action: **Export CSV** of one drilldown (aggregates only, up to 5,000 rows), audited as `analytics.export`.

### SEO & search (`/admin/seo`)

Permission: `analytics.read`. A sitemap inventory (the app fetches its own sitemaps and counts URLs), a local
on-page audit of tools and content, tools excluded from indexing, tools with too few inbound links, identifiable AI
referrals, and pages losing views. No actions. See [section 5](#5-what-is-deliberately-disabled) for the panels
that stay empty.

### Search Console (`/admin/seo/search-console`)

Permission: `analytics.read` to view; `jobs.manage` to resubmit sitemaps. Google Search performance for the last
28 days (ending three days ago, because Google's data lags) against the previous 28 days: clicks, impressions, CTR
and average position with deltas, a daily trend, top queries and pages, and **Opportunities** — deterministic,
data-driven actions sorted by estimated extra clicks: striking-distance queries (position 4–20), low CTR for the
position, decaying pages (clicks down 30% or more) and cannibalization (several of our pages on one query).
Thresholds scale with site size. Results are cached for one hour. Also lists the sitemaps registered in Search
Console with their submit/download times, errors and warnings.

Configuration: `GSC_SERVICE_ACCOUNT_JSON` (service-account key, raw or base64; falls back to the secret file used by
the panel on `/admin/seo`) and optionally `GSC_SITE_URL` (default `PUBLIC_ORIGIN` + `/`). The service-account email
must be a user of the property; sitemap submission needs Full permission. Without a key the page shows "Not
configured".

| Action | Permission | Effect | Audit action |
|---|---|---|---|
| Resubmit sitemaps | `jobs.manage` | Submits `/sitemap.xml` and any of our sitemaps already registered in Search Console | `gsc.sitemaps_submit` |

Automatic: the `seo.gsc_sitemaps` job (daily, on the existing worker) resubmits the sitemaps at most once every 23
hours and is skipped while Search Console is not configured.

### Growth & channels (`/admin/growth`)

Permission: `analytics.read`. UTM campaigns to sign-ups to confirmed orders, visitors and sign-ups by channel, a
drop-off summary, and the state of each distribution surface (Discord, Telegram, browser extension, embeds, RSS,
PWA). No actions.

### Content (CMS) (`/admin/content`, `/new`, `/[id]`, `/feed`, `/redirects`, `/media`)

Permission: `content.read` to view, `content.write` to edit, `content.publish` to publish.

News, guides and pages with versioning. Workflow: **draft → review → published → unpublished**.

| Action | Effect | Audit action |
|---|---|---|
| Create | New draft | `content.create` |
| Save | Bumps the version and stores a version record. Editing a **published** item requires a correction note (5+ characters) and the item must keep meeting the publish rules | `content.update`, `content.correct` |
| Submit / Publish / Unpublish / Back to draft | Publishing is blocked until the publish gate passes (below). The first publication queues social drafts | `content.submit`, `content.publish`, `content.unpublish`, `content.to_draft` |
| Roll back | Creates a new version copying an older one; history is never rewritten | `content.rollback` |
| Create translation | A draft copy of the item for another locale (same type and slug) | `content.translate` |
| Preview | Renders the Markdown exactly as the public site does. Nothing is stored | not audited |

**Publish gate:** title of at least 10 characters; description of 80–170 characters; body of at least 120 words;
news items need a source URL, source name and source publication date; an AI-generated draft needs the editor to
tick "I verified this against the source".

**News feed moderation (`/feed`):** official Valve posts fetched by the `news.fetch` job. Actions (`content.write`):
ignore, restore, or generate a draft (only when an Anthropic API key is configured). Audited as `feed.ignore`,
`feed.restore`, `feed.draft`. AI drafts land in the review queue unless `flag.news_auto_publish` is on.

**Redirects (`/redirects`):** 301 redirects and 410 "gone" rules, applied by the proxy within about a minute.
Validation refuses uppercase sources, the home page, `/admin` and `/api` paths, self-redirects and chains.
Audited as `redirect.create`, `redirect.update`, `redirect.delete`.

**Media (`/media`):** lists the built-in brand assets. Uploads are disabled (section 5).

### Social queue (`/admin/social`)

Permission: `content.read` to view; `content.write` to edit the text; `content.publish` to approve, reject or
reopen.

Draft posts for X, Telegram and Discord are created when content is published. Approval only marks a draft
`APPROVED`; editing an approved draft returns it to `DRAFT`. Nothing is posted from here (section 5). Audited as
`social.edit`, `social.approve`, `social.reject`, `social.reopen`.

### Tool registry (`/admin/tools`)

Permission: `tools.manage`.

Every tool in the code registry with its status, plus provider quota and error diagnostics. Tool metadata itself
changes through a code deployment.

| Action | Effect | Audit action |
|---|---|---|
| Disable / enable | Operational override stored in the `tools.overrides` setting | `tool.override` |
| Set notice | Plain-text maintenance notice shown above the tool (max 300 characters) | `tool.override` |
| Featured order | Ordering on the tools page | `tool.override` |
| Clear cache | Deletes cached provider data for that tool. The Steam profile and vanity caches are shared by all Steam tools | `tool.cache_clear` |
| Refresh data | Queues the tool's background job where one exists (player count, ban tracker) | `tool.refresh` |

#### Optional module: FACEIT

The card at the top of `/admin/tools` controls the FACEIT integration. It is off until you add a key, so the
public site shows no FACEIT pages, links or sitemap entries, and never contacts FACEIT.

To turn it on once FACEIT has approved your developer account:

1. In the FACEIT developer portal create a **server-side Data API key**.
2. `/admin/tools` → **Add API key** → paste the key and give a reason. The key is tested against FACEIT first
   and saved only if FACEIT accepts it. It is stored encrypted and is never displayed or logged.
   (Alternative: set `FACEIT_API_KEY` in the hosting environment; the card then shows "Set in the hosting environment".)
3. **Switch module on**. `/faceit-profile-finder` and `/faceit-stats` become public, indexable, and join the tools
   directory, sitemap and `llms.txt`.
4. Run a lookup on each page with a Steam profile you know has a FACEIT account and confirm the result. The
   integration was built against FACEIT's published Data API v4 but **could not be tested against the live API**
   before a key existed, so this first check matters. If anything looks wrong, switch the module off again.

**Switch module off** hides everything again immediately. **Remove saved key** deletes the stored key and switches
the module off. All four actions are owner-only, need a fresh authenticator check, and are written to the audit log.

### Jobs & workers (`/admin/jobs`, `/admin/jobs/[id]`)

Permission: `jobs.read` to view, `jobs.manage` to act. Details are in [OPERATIONS.md](OPERATIONS.md#the-worker).

| Action | Effect | Audit action |
|---|---|---|
| Pause all jobs / Resume | Global switch (`flag.jobs_paused`). Reason required | `jobs.pause`, `jobs.resume` |
| Run now | Queues one job for a schedule; at most one manual run per minute | `schedule.run_now` |
| Edit interval | 60 seconds to 30 days | `schedule.update` |
| Enable / disable a schedule | Stops or resumes scheduling of one job type | `schedule.update` |
| Retry | Dead-letter or discarded job back to the queue with a fresh attempt counter | `job.retry` |
| Discard | Dead-letter job marked discarded; the record is kept | `job.discard` |

### System health (`/admin/system`)

Permission: `system.read`. Database ping, worker heartbeat age, errors in the last 24 hours, process uptime,
deployment commit, database size, row counts and last migration, the backup and restore runbook, provider usage
for 14 days, alert thresholds, masked integration status with rotation instructions for each secret, and the
redacted error log. No secret value is ever shown. A machine-readable summary is at `/api/admin/system/health`.
No actions.

### Settings & flags (`/admin/settings`)

Permission: `settings.read` to view; `settings.write` (owner only, R) to change. See
[section 7](#7-settings-and-feature-flags).

### Audit log (`/admin/audit`)

Permission: `audit.read`; `audit.export` (owner only, R) for CSV. See
[section 10](#10-reading-the-audit-log).

---

## 5. What is deliberately disabled

These controls are visible but disabled, or their panels show "Unavailable". None of them is a bug.

| Feature | Where | State | Why |
|---|---|---|---|
| Social posting | `/admin/social`, "Post" button | Always disabled | Automated posting is not implemented. Approve the draft and post it by hand. This holds even when bot credentials are configured |
| Media upload | `/admin/content/media` | Disabled | There is no malware scanning for uploaded files. Articles are Markdown text and use the generated social preview image. Brand assets change through a code deployment |
| Promo codes | `/admin/finance`, "Create promo code" | Disabled | Not implemented: there is no promo-code model and no checkout support, so no codes exist |
| Keyword and competitor research | `/admin/seo` | Disabled | No licensed keyword data source is connected. No volumes, rankings or competitor figures are shown because there is no lawful source for them |
| Search Console and Bing data | `/admin/seo` | "Unavailable" | Only ownership-verification tokens are supported (`GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`). No performance API is connected, so impressions, clicks, queries, submitted and indexed counts are not shown and are never estimated |
| Scheduled publishing | Content editor, "Planned publication" | Planning only | The date feeds the editorial calendar. Nothing is published automatically; publish by hand |
| Evidence file upload | User-facing case form | Off | Evidence is text only until malware scanning and private storage exist |

Also off by default through flags: paid checkout, email notifications, AI auto-publish, Discord, Telegram
(section 7).

---

## 6. Turning on paid checkout

Paid checkout is controlled by `flag.premium_checkout`, default **off**. Only the **owner** can change it, and a
fresh authenticator code is required.

Before turning it on:

1. **Legal review is done.** Terms, refund policy and privacy policy cover the paid product. This is a precondition,
   not a formality: the flag's own help text says to keep it off until live payments and the legal review are
   approved.
2. `NOWPAYMENTS_API_KEY` and `NOWPAYMENTS_IPN_SECRET` are set on the web service. `NOWPAYMENTS_SANDBOX=1` points the
   app at the provider's sandbox API; unset or `0` means live.
3. The provider's IPN (webhook) URL points at `https://cs2police.com/api/payments/nowpayments/ipn`.
4. A test payment has produced a valid webhook: check `/admin/finance/webhooks` for an event with a valid
   signature.
5. The price is right: `price.enhanced_report_cents` (default 299).

Then either:

- **`/admin/finance` → "Turn checkout on".** The button stays disabled until both provider variables are
  configured. A reason is required; state in it that the approvals above are in place.
- **`/admin/settings` → flags → "Premium checkout (live payments)".** This path does not check the provider
  variables and does not force a reason, so prefer the Finance page.

The change takes effect within about 15 seconds (settings cache). Even with the flag on, checkout stays unavailable
to users if the provider variables are missing, or if no configured currency can currently carry the price: a
currency is offered only when the provider's minimum, plus 15% headroom, is below the price.

To stop sales, use **"Turn checkout off"** on the same page. Invoices already issued can still be paid and are
fulfilled.

---

## 7. Settings and feature flags

Settings are stored in the `Setting` table; anything not stored uses the default from `src/lib/settings.ts`.
Changes are validated on the server (unknown keys, wrong types and out-of-range values are rejected), audited with
before and after values, and take effect within about **15 seconds** on every instance. "Reset" removes the stored
value so the default applies again.

Only the owner can change settings. Each change needs a fresh authenticator code.

### Feature flags and kill switches

| Key | Default | Meaning |
|---|---|---|
| `flag.reporting` | `true` | Off: no new cases can be prepared or saved; existing cases stay readable |
| `flag.premium_checkout` | `false` | Off: no new orders or invoices. See section 6 |
| `flag.watchlist` | `true` | Off: users cannot add to the watchlist and the `watchlist.poll` job skips its run |
| `flag.email_notifications` | `false` | Off: no email is sent at all; notifications appear in the dashboard only. Email also needs `RESEND_API_KEY` |
| `flag.news_auto_publish` | `false` | Off (recommended): every AI draft waits for a human. On: drafts that pass the validator publish without review |
| `flag.ai_drafts` | `true` | Off: official posts are still fetched but no AI draft is queued. Drafts also need `ANTHROPIC_API_KEY` |
| `flag.inventory_lookup` | `false` | Reserved for inventory-based tools. No code reads this flag yet |
| `flag.faceit` | `false` | Switch for the optional FACEIT module. Off: the two FACEIT tool pages and `/api/faceit` answer 404, and nothing is requested from FACEIT. It can only be turned on from `/admin/tools` once an API key is configured |
| `flag.discord` | `true` | Kill switch. The Discord endpoint only works when `DISCORD_PUBLIC_KEY` is set in the hosting environment (it is, in production). Off: the endpoint answers 404 |
| `flag.telegram` | `true` | Kill switch. The Telegram webhook only works when `TELEGRAM_BOT_TOKEN` is set (it is, in production). Off: the webhook answers 404 |
| `flag.signups` | `true` | Off: new accounts cannot be created; existing users can still sign in. The owner bootstrap is exempt |
| `flag.maintenance` | `false` | Maintenance mode. When on, every public page answers HTTP 503 with a short "back shortly" page and `Retry-After`; `/admin`, `/signin` and the API stay reachable so staff can turn it off. Takes effect within about a minute (the proxy caches the switch for 60 seconds) |
| `flag.jobs_paused` | `false` | On: the worker claims no jobs and enqueues no schedules; the heartbeat continues. Also on the Jobs page |
| `flag.analytics` | `true` | Off: first-party page views and events are not recorded. It does not control the Google tag or Clarity, which are set by environment variables |

### Commerce

| Key | Default | Meaning |
|---|---|---|
| `price.enhanced_report_cents` | `299` | Price of an Enhanced Report in US cents, for new orders only. Both the Settings and Finance pages accept 100–5000 |
| `payments.currencies` | `btc, eth, ltc, usdtbsc, usdcbsc, usdtmatic, trx, sol, xrp, ton, doge` | Pay currencies offered at checkout (provider ticker codes, lowercase). At least one |
| `premium.monitoring_days` | `90` | Days of monitoring granted with an Enhanced Report or a staff grant (1–730) |

### Anti-abuse limits

| Key | Default | Meaning |
|---|---|---|
| `limit.cases_per_day` | `10` | New cases per user per day (1–200) |
| `limit.cases_per_target_days` | `7` | Days during which a repeat case by the same user about the same account returns the existing case instead of creating a new one (1–90) |
| `limit.lookups_per_minute` | `20` | Steam lookups per client per minute (1–600) |
| `limit.watchlist_max` | `10` | Watched accounts per user (1–500) |
| `limit.watchlist_poll_minutes` | `360` | Minimum minutes between ban re-checks of one account (60–10080). Slow on purpose |

### Retention

| Key | Default | Meaning |
|---|---|---|
| `retention.evidence_days` | `90` | Encrypted case evidence is erased this many days after it was stored (1–365) |
| `retention.pageviews_days` | `400` | Page views and events older than this are deleted (30–800) |
| `retention.cache_minutes` | `15` | Minutes a fetched public Steam profile may be served from cache (1–1440) |
| `retention.archived_case_days` | `365` | Archived cases are deleted after this many days (30–3650) |

### Locales, brand, navigation, legal

| Key | Default | Meaning |
|---|---|---|
| `locales.enabled` | `["en"]` | Locales marked as enabled in the content editor's locale list. `en` must stay in the list |
| `brand.tagline` | `Play Fair. Fight Cheaters.` | Short brand line (max 80 characters) |
| `brand.contact_email` | the site's support address | Public contact address |
| `nav.announcement` | empty | Announcement bar text (plain text, max 200 characters). Empty hides the bar |
| `legal.updated` | `2026-12-06` | "Last updated" date for the legal documents (ISO date, not in the future) |

These five are stored and validated, but at the time of writing no public page, sitemap or routing code reads
them: `locales.enabled` only affects the editor's locale list and `legal.updated` only appears in the settings
page's legal self-check. Confirm on the live site after changing any of them.

### Managed elsewhere

| Key | Default | Meaning |
|---|---|---|
| `tools.overrides` | `{}` | Per-tool disable switch, notice and featured order. Edited at `/admin/tools`; the settings page refuses to change it |

### Alerts

| Key | Default | Meaning |
|---|---|---|
| `alerts.webhook_url` | empty | Where the `alerts.check` job posts. Must be an `https://` URL on `discord.com` or `hooks.slack.com`. Shown and audited masked |
| `alerts.email` | empty | Alert email address. Needs working email (key and `flag.email_notifications`). Shown masked |
| `alerts.error_rate_threshold` | `25` | Alert when this many `api`, `provider`, `payments` or `job_dead` errors occur within 15 minutes (1–10000) |
| `alerts.monthly_spend_usd` | `80` | Budget reference shown on System health. Informational only; nothing enforces it |

---

## 8. Refunds

**Refunds are executed in the NOWPayments dashboard, not in this application.** The application never moves money
and cannot fabricate a refund. It records one only after the provider itself reports the payment as refunded.

Steps, all on the order page (`/admin/finance/orders/[id]`, permission `finance.manage`, reason required each time):

1. **Mark refund requested.** Allowed when funds were received: the order is `CONFIRMED` or `PARTIALLY_PAID`, or
   it is `EXPIRED`/`FAILED` with a paid amount recorded. No money moves. The status becomes `REFUND_REQUESTED`, and
   a refund ticket is opened for the customer (or the open one is updated). The entitlement stays active for now.
2. **Issue the refund in the NOWPayments dashboard.**
3. **Record refund completed at provider.** The application asks the provider for the payment's state. Only if the
   provider reports `refunded` for this order's payment does the status become `REFUNDED`; the entitlement is
   revoked and the linked case loses its Enhanced status. Anything else is refused and nothing changes.

If the provider sends a `refunded` webhook first, the same result happens automatically (`order.refunded`).

Made a mistake at step 1? **Cancel refund request** returns the order to the exact status it had before, taken from
the audit record of the request.

Under-payments, over-payments and funds received on an expired invoice appear in the reconciliation queue on the
Finance overview with the reason. Use reconciliation notes to record what you agreed with the customer.

---

## 9. Abuse reports and removing a case

Abuse reports come from the public form at `/report-abuse` (5 per hour per connection). Types: case misuse,
harassment, content, impersonation, other.

1. Open `/admin/abuse`. The list shows metadata only; open a report to read the message and, if given, the contact
   address.
2. **Related records.** If the reference names a case id (`CSP-…`) or a SteamID64, the page links to the matching
   cases and users and shows how many cases exist about that SteamID.
3. Investigate. Open the linked case; look at the reporter-behaviour signals and the reporter's other cases. Reveal
   the evidence only if you need to read it, and give the real reason: the reveal is audited.
4. Act on what you find, on the case page:
   - **Remove abusive content.** The case's stored evidence is **permanently erased**, the reason is stored on the
     case, and the reporter no longer sees the case. "Restore removed case" brings back the metadata only.
   - **Disable reporting for the reporter** if the account is misusing the tool.
   - **Add a risk flag** so other staff see the pattern.
   - For serious misuse, **suspend** the account from its user record.
5. Close the report on the abuse page: **Resolve** (note what was done) or **Dismiss** (note why no action was
   taken). The note is required. **Reopen** needs a reason and keeps the earlier note in the audit log.

Audit actions: `abuse.resolve`, `abuse.dismiss`, `abuse.reopen`, `case.remove`, `case.restore`,
`case.evidence_view`.

The system also raises a signal on its own: when five or more distinct reporters prepare cases about one account
within 24 hours, the newest reporter's account receives the `possible_campaign` risk flag and the audit log records
`safety.campaign_signal`. Treat it as a prompt to look, not as a finding.

---

## 10. Reading the audit log

`/admin/audit` is an append-only record of admin mutations and security events. A database trigger rejects any
`UPDATE` or `DELETE` on the table, so records cannot be edited or removed, including by staff.

Each row has:

| Column | Meaning |
|---|---|
| When | Timestamp |
| Actor | The staff member (click to filter by them), with the role they held at the time. "System" means an automatic action with no actor, for example a provider-webhook refund |
| Action | A dotted name such as `user.suspend`. Click to filter by it |
| Subject | Record type and id, linked where a page exists (users, tickets) |
| Reason | The reason typed by the actor, where one was required |
| IP hash | A keyed hash of the IP address; raw addresses are never stored |
| Change | Expand to see the before and after values, with sensitive keys redacted |

Filters: free text (action, reason or id), actor id (or `system`), action (exact, or a prefix with `*`, for example
`user.*`), subject type, subject id, and a date range.

Useful filters:

| Question | Filter |
|---|---|
| Who changed a setting or flag? | Action `setting.*` and `settings.*` (the Finance checkout switch and price write `settings.update`; the settings page writes `setting.update` and `setting.reset`) |
| Everything done to one user | Subject type `User`, subject id = the user's id (also linked from the user record) |
| Role changes and 2FA resets | Action `user.role_assign`, `staff.2fa_reset` |
| Who read case evidence? | Action `case.evidence_view` |
| Who opened a case? | Action `case.view` |
| Payment history of an order | Subject type `Order`, subject id = the order's internal id |
| Exports | Action `users.export_csv`, `user.export`, `finance.export`, `analytics.export`, `audit.export_csv` |
| Failed authenticator codes | Action `mfa.failed` |
| Job and schedule changes | Action `job.*`, `jobs.*`, `schedule.*` |

Other actions you will see: `owner.bootstrap`, `user.signup`, `user.self_delete`, `mfa.enabled`,
`safety.campaign_signal`, `order.fulfilled`, `order.refunded`.

**Export CSV** (owner only, fresh authenticator code) exports the current filter, up to 10,000 rows, and is itself
audited.


## Two-factor is optional

Since 2026-12-06 the admin panel no longer forces an authenticator. Turn it on for your account at
`/admin/account` → "Two-factor authentication". Once on, a code is asked at every sign-in and before sensitive
actions. Leaving it off means the password is the only protection for the whole panel.

## Giveaway winners and Steam trade links

Under **Giveaways**, filter entries to winners after the draw. Contact each winner within seven days of the draw. Adding a link at signup has no effect on a player's odds.

1. Choose **Email winner** once. Sending requires Resend and `flag.email_notifications`. If sending fails, check the provider before retrying. If you send the message yourself, use **Record manual email** immediately after sending. It records the current time without sending another message.
2. A winner with a saved link can receive the prize without replying. Otherwise, the winner has 24 hours from the notification to add a valid link at https://cs2police.com/giveaway#enter or reply to the email. Include both options and the deadline in manual messages.
3. For email replies, verify the sender against the entry and use **Record email reply**. Enter the mailbox arrival time in UTC, for example `2026-12-25T18:35:10Z`. The app checks the link against the winning Steam account. A timely reply can be recorded after the deadline.
4. Refresh the list after expiry. Check the inbox, including spam, before using **Redraw one** for a missing link. The replacement gets their own notification and deadline. The app closes late online claims automatically. A staff member confirms the redraw.
5. Mark the prize delivered after sending it. Steam delivery problems have a separate seven-day window from the first delivery attempt. Keep trade links and email addresses out of notes and audit reasons.
