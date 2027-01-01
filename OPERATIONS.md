# Operations runbook

How to keep CS2Police running, what to check, and what to do when something breaks. It describes the behaviour of
the code as it is. Deployment steps are in [DEPLOYMENT.md](DEPLOYMENT.md); the admin screens are described in
[ADMIN_GUIDE.md](ADMIN_GUIDE.md); security controls are in [SECURITY.md](SECURITY.md).

## Production at a glance

| Item | Value |
|---|---|
| Host | Render, Frankfurt |
| Web service | `cs2police` (`1c-2g` plan), auto-deploys from branch `claude/magical-edison-qsx6fb` |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm run start:prod` (`prisma migrate deploy`, then `next start`) |
| Database | Render Postgres 16 `cs2police-db` (`0.5c-1g`, 1 GB RAM), reachable only on the private network |
| Worker | In the web process (`WORKER_INPROCESS=1`) |
| Domain | cs2police.com, registered at Spaceship with DNS there: `A @ → 216.24.57.1`, `CNAME www → cs2police.onrender.com` |
| Email | Resend, sending domain cs2police.com |

Because migrations run in the start command, **the web service cannot start while the database is unreachable or a
migration fails.**

---

## Health checks

| Endpoint | Auth | What it checks | Healthy | Unhealthy |
|---|---|---|---|---|
| `GET /api/health` | none | Liveness: the process answers. No dependencies | `200 {"status":"ok","commit":"…","uptimeSec":…}` | no answer |
| `GET /api/ready` | none | Readiness: `SELECT 1` against the database | `200 {"status":"ready","dbMs":…}` | `503 {"status":"unavailable"}` |
| `GET /api/admin/system/health` | staff with `system.read`, TOTP-verified | Database ping, worker heartbeat age, uptime, commit | `200`, `"ok": true` | `503` when the database is down; `"ok": false` when the heartbeat is missing or stale |

`/api/health` and `/api/ready` are not redirected to the canonical host, so they also answer on the Render
hostname. Use `/api/ready` for external uptime monitoring and as the platform health check. The `commit` in
`/api/health` is the first 12 characters of `RENDER_GIT_COMMIT`: use it to confirm which build is live.

The same information, with history and logs, is on **`/admin/system`**.

---

## The worker

Background work runs on a small Postgres-backed queue (`Job` and `JobSchedule` tables). There is no Redis and no
external scheduler.

### How it runs

- **In-process (production):** with `WORKER_INPROCESS=1`, `src/instrumentation.ts` starts the loop when the Node
  server boots (never during `next build`). The log line is `{"level":"info","at":"worker","msg":"in-process worker started"}`.
- **Standalone:** `npm run worker` runs the identical loop from `worker/index.ts`. It needs the same environment
  variables as the web service. Running both, or several instances, is safe: jobs are claimed with
  `FOR UPDATE SKIP LOCKED` and schedule slots are de-duplicated by an idempotency key.

Each cycle (every 5 seconds) the worker:

1. Skips all work if `flag.jobs_paused` is on.
2. Enqueues one job for every enabled schedule that is due.
3. Runs up to 20 due jobs.
4. Writes the heartbeat.

On start it creates any missing schedule rows with the default intervals. It never overwrites an interval or an
enabled state that staff changed.

### Heartbeat

The worker upserts the `Setting` row `worker.heartbeat` (`{ at, id }`) every cycle, **including while paused**.
The admin treats a heartbeat older than **120 seconds** as stale. Where to see it: `/admin/system`, `/admin/jobs`,
`/admin/monitoring`, the overview, and `/api/admin/system/health`.

A stale or missing heartbeat means the worker is not running: check that `WORKER_INPROCESS=1` is set on the web
service and that the service is up, then look at the service logs for lines with `"at":"worker"`.

### Jobs

| Job | Default schedule | What it does |
|---|---|---|
| `metrics.players` | every 10 min | Samples the CS2 concurrent player count from Steam into `MetricSnapshot`. Fails (and retries) if Steam returns nothing |
| `watchlist.poll` | every 30 min | Deletes expired "enhanced" watchlist items, then re-reads public ban records for watched accounts that are due (not checked within `limit.watchlist_poll_minutes`, up to 300 items per run, 100 SteamIDs per API call). On a change it stores a `BanObservation` and creates a notification for each watcher. Skips when `flag.watchlist` is off or `STEAM_API_KEY` is missing |
| `news.fetch` | hourly | Fetches the latest official CS2 announcements from Steam and stores new ones as source items. If a stored post was edited, content drafted from it is flagged outdated. Queues a `news.draft` job per new post when `flag.ai_drafts` is on and `ANTHROPIC_API_KEY` is set |
| `notifications.deliver` | every 5 min | Sends up to 50 pending email notifications. Without a verified address, with the user opted out, or with email switched off, the notification becomes in-app only |
| `retention.cleanup` | daily | Applies the retention rules. See [Data retention](#data-retention) |
| `content.outdated` | daily | Flags published content not updated for 180+ days as needing review |
| `alerts.check` | every 15 min | Counts recent errors and sends an alert above the threshold. See [Monitoring and alerts](#monitoring-and-alerts) |
| `seo.indexnow` | hourly | Submits changed published content URLs to IndexNow. Skips when `INDEXNOW_KEY` is not set. See [IndexNow key](#indexnow-key) |
| `news.draft` | on demand | Asks the Anthropic API for a summary of one stored official post, validates it against the source, and saves it for review (or publishes it when the validator passes **and** `flag.news_auto_publish` is on). Up to 3 attempts |
| `social.draft` | on demand | Creates draft posts for X, Telegram and Discord for a published item. Nothing is posted |

Intervals can be changed per schedule at `/admin/jobs` (60 seconds to 30 days), and each schedule can be disabled
or run immediately ("Run now", at most once per minute).

### Failures, retries and the dead-letter queue

- A failed job is re-queued with exponential backoff: `min(3600, 30 × 2^attempts)` seconds, so roughly 1, 2, 4 and
  8 minutes.
- After `maxAttempts` (5 by default) it becomes **`DEAD`** and an error of kind `job_dead` is logged, which counts
  towards alerts.
- A job stuck in `RUNNING` for more than 15 minutes (for example after a restart mid-job) is claimed again
  automatically.
- A job type with no handler fails with `no handler for job type …`.

**Dead-letter retry:** `/admin/jobs?status=DEAD` → open the job, read `lastError`, fix the cause, then **Retry**.
The job returns to the queue with a fresh attempt counter. Handlers are written to be idempotent, so retrying is
safe. **Discard** takes a dead job out of the queue but keeps the record; a discarded job can still be retried.

### Pausing jobs

`/admin/jobs` → **Pause all jobs** (permission `jobs.manage`, reason required), or the `flag.jobs_paused` setting.
While paused, no job is claimed and no schedule is enqueued; a job already running finishes; the heartbeat
continues. The switch takes effect within about 15 seconds. Paused means paused for everything: notifications, ban
monitoring, retention and alerts all stop. Resume from the same page.

Schedules that came due during the pause run once after resuming, not once per missed slot.

---

## Monitoring and alerts

### Owner health checks

The in-process production worker starts the monitor when `CS2POLICE_ALERT_EMAIL` is set.
Set this service-only variable to one private owner mailbox, then redeploy. Remove it and
redeploy to stop the direct checks and email. Configure `RESEND_API_KEY` and a verified
`EMAIL_FROM`. No address belongs in the source tree. The admin job pause and marketing
preferences do not pause these operational checks. They use independent timers so queue
backlogs and database outages cannot block the alert loop.

- The database check runs every ten seconds with a four-second timeout. After a failure
  it waits 1.5 seconds and tries again. Two failures trigger an email. The running process
  suppresses further notices for the same outage once accepted and sends a recovery notice.
  A restart resets the in-memory incident state. Render failure notifications and the
  independent ChatGPT incident task cover gaps when the process itself is down.
- Every 15 minutes the worker reads finalized Google web property totals and sitemap
  health. It compares one day and three days with the same weekdays one week earlier.
  The thresholds are a 50% fall in impressions (baseline at least 100) or clicks (at
  least 20), or a five-place worsening in average position (at least 100 impressions
  in both periods). Missing days do not count as zero. Missing or over-four-day-old
  reports, sitemap errors and access failures also trigger notices. Identical Google
  warnings use a per-day idempotency key and may repeat on a new UTC day.
- Check private Render application logs for `CS2Police monitor started`,
  `CS2Police search health`, `CS2Police database down`, `CS2Police database recovered`
  and `CS2Police owner alert`. An accepted email means the provider accepted the
  request. Check delivery events separately if mail is missing. Search logs are
  aggregate only. Never copy credentials, email addresses or raw logs into reports.

### What the application records

- **Error log** (`ErrorLog`, shown redacted on `/admin/system`, kept 60 days). Kinds: `api` (unhandled error in a
  route), `provider` (an outbound call failed after retries), `payments` (webhook processing threw), `auth` (Steam
  sign-in rejected or failed), `job_dead`, and `404`.
- **Provider usage** (`ApiUsage`): calls and errors per provider per UTC day, shown for 14 days on `/admin/system`
  and `/admin/tools`.
- **Job alerts** on `/admin/jobs`: no or stale heartbeat, jobs paused, dead-letter jobs, jobs running longer than
  15 minutes, queued jobs more than 10 minutes overdue.
- **Process logs** in the Render dashboard. Worker loop errors are JSON lines with `"at":"worker"`.

### Provider circuit breaker

Every outbound call goes through `providerFetch()` (`src/lib/usage.ts`):

- 8-second timeout by default (90 seconds for the Anthropic API), up to 2 retries with 300 ms and 600 ms backoff.
- HTTP 5xx and 429 count as failures.
- After **5 consecutive failed calls** to one provider, calls to that provider fail immediately for **60 seconds**
  ("circuit open"). The next success closes it.
- The breaker lives in process memory: it resets on restart and is not shared between instances or with a
  standalone worker.
- Failures are logged as `provider` errors with any `key=` query value redacted.

### Alerts

The `alerts.check` job runs every 15 minutes and counts errors of kind `api`, `provider`, `payments` and
`job_dead` in the last 15 minutes. At or above the threshold it sends:

| Setting | Default | Meaning |
|---|---|---|
| `alerts.error_rate_threshold` | 25 | Number of errors in 15 minutes that triggers an alert |
| `alerts.webhook_url` | empty | Discord or Slack webhook URL (`https://discord.com/…` or `https://hooks.slack.com/…`). Empty disables webhook alerts |
| `alerts.email` | empty | Alert address. Email is sent only when `RESEND_API_KEY` is set and `flag.email_notifications` is on |
| `alerts.monthly_spend_usd` | 80 | Budget reference shown on `/admin/system`. Informational; nothing enforces it |

Set these at `/admin/settings` (owner only). Things to know:

- **Alerts depend on the worker.** If the worker is down or paused, no alert is sent. Monitor `/api/ready` and the
  heartbeat from outside.
- There is no de-duplication: while errors stay above the threshold, an alert is sent on every run.
- `auth` and `404` errors do not count towards the threshold.
- Until a webhook or an email address is configured, the job only records the count in its result.

---

## Incident playbooks

For any incident: note the time, check `/api/ready`, `/admin/system` and the Render service logs, and write down
what you changed. Feature flags take about 15 seconds to apply.

### Steam API down or rate-limited

Symptoms: `provider` errors for `steam`, lookups show "unavailable", `metrics.players` and `watchlist.poll` jobs
fail and retry, new sign-ins fail.

What the application already does:

- Profile lookups serve the cached copy, clearly timestamped, when a fresh fetch fails. Unavailable data is never
  shown as "clean".
- The circuit breaker stops hammering Steam for 60 seconds after 5 consecutive failures.
- Jobs back off and retry; ban polling simply resumes on a later run.
- Existing sessions keep working. Only **new sign-ins** need Steam, because the OpenID assertion is verified with
  Steam directly.

What to do:

1. Confirm it is Steam and not the key: an invalid or revoked `STEAM_API_KEY` looks similar. `/admin/system` shows
   whether the key is configured and the recent `provider` errors.
2. Wait. Do not raise limits or clear caches: the cache is what keeps lookups useful during the outage.
3. Afterwards, retry any `DEAD` jobs at `/admin/jobs?status=DEAD`.
4. If it was the key, rotate it (see [Leaked or revoked secret](#leaked-or-revoked-secret)).

### Payment webhook failures and reconciliation

Open `/admin/finance/webhooks`. Each event shows whether its signature was valid and the result.

| Result | Meaning | Action |
|---|---|---|
| `rejected_bad_signature` (HTTP 401) | The signature did not match `NOWPAYMENTS_IPN_SECRET` | If every event is rejected, the secret on the service differs from the one in the NOWPayments dashboard: fix the variable and redeploy. Isolated rejections are forged or malformed calls: ignore them. Such events are never replayed |
| `awaiting_provider_confirmation` (HTTP 202) | The webhook said "finished" but the provider API did not confirm it yet | Re-check the order later |
| `mismatch_needs_reconciliation` | Price or pay currency differs from the stored order | Open the order, compare with the provider dashboard, add a reconciliation note |
| `unknown_order` | No order with that id | Usually a test or a call from another environment |
| `duplicate_ignored`, `ignored_stale_transition` | Replay or out-of-order event | None |
| HTTP 500 | Processing threw (logged as a `payments` error) | The provider retries; processing is idempotent. Fix the cause shown in the error log |

The endpoint is rate-limited to 120 requests per minute per source address and rejects bodies over 20,000
characters.

To reconcile an order: `/admin/finance/orders/[id]` → **Re-check with provider** (or **Replay-safe retry** on a
webhook event, which does the same thing). The application asks NOWPayments for the live state and fulfils only if
the provider reports `finished` and the order id, price, currency and paid amount all match. Staff can never set a
payment status by hand. Orders that need a human are listed under "Orders needing reconciliation" on
`/admin/finance`: under-paid, funds received on an expired or failed invoice, confirmed with less paid than
invoiced, or carrying a note.

If the provider API itself is down, webhooks that say "finished" stay at `awaiting_provider_confirmation`. Nothing
is lost: re-check those orders when the provider is back.

To stop new orders during a payment incident, turn checkout off at `/admin/finance` (owner). Invoices already
issued can still be paid.

Refunds are issued in the NOWPayments dashboard and then recorded; see
[ADMIN_GUIDE.md](ADMIN_GUIDE.md#8-refunds).

### Database unreachable

Symptoms: `/api/ready` returns 503, pages that need data fail, the worker logs errors every 5 seconds, a restart
or deploy fails at `prisma migrate deploy`.

Side effect to know about: when settings cannot be read, the application **falls back to the built-in defaults**
for 15 seconds at a time. During a database outage, flags behave as their defaults (for example checkout off).

1. Check the status of `cs2police-db` in the Render dashboard and Render's status page.
2. Check that `DATABASE_URL` on the web service is the database's **internal** connection string. The database
   accepts connections only from the private network.
3. Check memory, disk and active connections on the database metrics page. On December 22, 2026,
   repeated signal 9 exits and database recovery on the 256 MB plan prompted an upgrade to 1 GB RAM.
   Keep the Prisma pool cap. If this recurs, correlate process exits with jobs and memory peaks.
   `/admin/system` shows database size and row counts when it is reachable.
4. Do not redeploy repeatedly: the start command needs the database, so the service will not come up until the
   database is back.
5. When the database is back, confirm `/api/ready`, then the worker heartbeat. Jobs left in `RUNNING` are claimed
   again after 15 minutes. After the five-minute homepage cache refresh, check the news cards, the current
   giveaway if open and the Steam sample timestamp.
6. If data is damaged or lost, follow [Restore](#restore).

### Suspected abuse campaign

Signs: many cases about one Steam account from different reporters, one reporter preparing many cases, a burst of
abuse reports, a spike of new accounts.

What the application already does: one user cannot prepare more than `limit.cases_per_day` cases a day or a second
case about the same account within `limit.cases_per_target_days`; self-reports are blocked; when five or more
distinct reporters prepare cases about one account within 24 hours, the newest reporter is flagged
`possible_campaign` and the audit log records `safety.campaign_signal`.

Remember that cases are private and are never submitted to Steam by the application, so a campaign here does not
by itself produce Steam reports. The risk is harassment and misuse of the service.

1. `/admin/cases?signals=1` lists cases whose reporter-behaviour signals crossed the thresholds. Open a few.
2. `/admin/users?flag=possible_campaign` lists the flagged accounts.
3. Act per account: **disable reporting** for the reporter, **remove** abusive cases (this erases their evidence),
   **suspend** clear offenders. Up to 100 users can be handled at once with a bulk action (admin or owner).
4. If it is still growing, the owner can tighten it at `/admin/settings`: lower `limit.cases_per_day`, turn
   `flag.signups` off to stop new accounts, or turn `flag.reporting` off to stop all case preparation.
5. Check `/admin/abuse` for complaints from the targeted person and answer them.
6. Afterwards, restore the settings and note the reasons; every step is in the audit log.

### Leaked or revoked secret

Act in this order: **rotate at the provider, update the variable on the Render web service, redeploy, verify.**
`/admin/system` shows which variables are configured (never their values) and repeats the per-provider steps.
After any leak, run `npm run secret-scan` locally and remove the secret from wherever it leaked.

| Variable | How to rotate | What the rotation invalidates or breaks |
|---|---|---|
| `SESSION_SECRET` | Generate a new value (`openssl rand -base64 48`), update, redeploy | See the note below |
| `ENCRYPTION_KEY` | **Do not rotate without a re-encryption plan** | See the warning below |
| `STEAM_API_KEY` | Revoke and register a new key on Steam's Web API key page for the production domain | The old key stops working at once; lookups and ban polling fail until the new key is deployed |
| `NOWPAYMENTS_API_KEY` | NOWPayments dashboard → API keys: create a new key, delete the old one | Invoice creation and payment re-checks fail until deployed. Place a sandbox test order afterwards |
| `NOWPAYMENTS_IPN_SECRET` | NOWPayments dashboard → payment settings: generate a new IPN secret | Webhooks signed with the old secret are rejected. Deploy immediately, then re-check orders that were pending during the gap |
| `ANTHROPIC_API_KEY` | Anthropic Console: create a new key, disable the old one | AI news drafts fail until deployed; nothing user-facing |
| `RESEND_API_KEY` | Resend dashboard: create a sending-only key, delete the old one | Email fails until deployed; notifications fall back to in-app or are marked failed |
| `DISCORD_BOT_TOKEN` | Discord Developer Portal → Bot → Reset Token | Only relevant when the Discord integration is enabled |
| `TELEGRAM_BOT_TOKEN` | Revoke through Telegram's BotFather and set the new token | Only relevant when the Telegram integration is enabled |
| FACEIT key | Regenerate in the FACEIT developer portal, then `/admin/tools` → Replace API key (or update `FACEIT_API_KEY` if it was set in the environment) | Only relevant when the optional FACEIT module is on |
| `OPENAI_API_KEY` | Regenerate at the provider | No code uses this key at the time of writing |
| `INDEXNOW_KEY` | See [IndexNow key](#indexnow-key) | — |
| `DATABASE_URL` (database password) | Rotate the credentials in the Render dashboard and update the variable | The service cannot reach the database until the variable matches |
| `OWNER_STEAM_ID`, `DISCORD_PUBLIC_KEY`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`, `GTM_ID`, `CLARITY_ID` | Not secrets | — |

**`SESSION_SECRET` — what rotation actually does.** The secret keys the HMACs used for the Steam sign-in state
cookie, IP hashes, the daily visitor hash, and the Telegram webhook secret token. Rotating it:

- breaks any Steam sign-in that is in progress (the user simply signs in again);
- changes every IP hash, so rate-limit counters start from zero and IP hashes stored earlier (sessions, audit log)
  can no longer be compared with new ones;
- changes visitor hashes, so the same visitor is counted twice on the day of rotation;
- changes the Telegram webhook secret token, so the Telegram webhook must be registered again if that integration
  is on.

It does **not** end existing sessions: session cookies are random tokens stored as SHA-256 hashes and do not
depend on this secret. If you are rotating because sessions may be compromised, also sign everyone out. For one
account use "Revoke all sessions" on the user record. For everyone:

```sql
UPDATE "Session" SET "revokedAt" = now(), "revokedReason" = 'secret rotation' WHERE "revokedAt" IS NULL;
```

**`ENCRYPTION_KEY` — do not rotate casually.** It encrypts case evidence and staff TOTP secrets (AES-256-GCM). The
moment the key changes:

- all stored case evidence becomes unreadable ("could not be decrypted with the current key");
- **every staff member's authenticator stops working**, including the owner's, because the stored TOTP secrets
  cannot be decrypted. Nobody can pass `/admin/mfa`.

There is no re-encryption tool in this repository. If the key must change, plan it first: with the old key still
in place, decrypt and re-encrypt every `Case.evidenceEnc`, `Case.evidenceItemsEnc` and `User.totpSecretEnc` value
under the new key in a maintenance window, then switch the variable. If the key is lost and cannot be recovered,
the evidence is gone, and staff access is restored by clearing `totpSecretEnc` and `totpEnabledAt` for staff rows
so that they enrol again.

### Owner lost their authenticator

Try a recovery code first (`/admin/mfa` → "Use a recovery code"). If none are left, nobody can reset the owner inside the application.

1. Confirm the request really comes from the owner, out of band.
2. Connect to the production database. It accepts connections from the private network only; see
   [DEPLOYMENT.md](DEPLOYMENT.md) for the hosting setup.
3. Clear the second factor for the owner's row only:

   ```sql
   UPDATE "User" SET "totpSecretEnc" = NULL, "totpEnabledAt" = NULL, "recoveryCodeHashes" = '{}'
   WHERE "isSuperAdmin";   -- or: WHERE "steamId" = '<owner SteamID64>' AND "role" = 'OWNER' for a Steam-based owner
   ```

4. The owner signs in at `/admin/login` (or with Steam), opens `/admin` and enrols a new authenticator.
5. Record the intervention. This change is made outside the application, so it is **not** in the audit log.

For any other staff member, the owner uses **Reset 2FA** at `/admin/staff` instead.

---

## Backups and restore

### Backups

The application takes no backups itself. The database is a managed Render Postgres instance on the basic plan;
Render provides the backups and point-in-time recovery that this plan includes. **Confirm the actual retention
window and the most recent recovery point in the Render dashboard** (database → Recovery / Backups) rather than
assuming a number, and re-check after any plan change.

There is no off-site copy. Taking a periodic logical export and storing it elsewhere is a listed follow-up in
[SECURITY.md](SECURITY.md).

What a database backup contains: everything, including encrypted evidence and encrypted TOTP secrets. A restored
database is only fully usable with the **same `ENCRYPTION_KEY`**. Keep that key, `SESSION_SECRET` and the other
environment variables in a password manager; they are not in the database or the repository.

### Restore

1. Declare the incident. Pause background jobs (`/admin/jobs`) if the admin is reachable, and turn checkout off.
2. In the Render dashboard open the database → Recovery / Backups and choose the recovery point: the last moment
   before the incident.
3. Restore into a **new** database instance. Never overwrite the live one.
4. Run `npx prisma migrate status` against the restored instance and confirm the migrations match the code being
   deployed.
5. Point `DATABASE_URL` of the web service (and of a standalone worker, if one exists) at the restored instance
   and redeploy.
6. Verify: `/api/ready` is green, `/admin/system` shows the expected last migration and row counts, sign-in works,
   the latest orders reconcile against `/admin/finance/webhooks` and the provider dashboard, and the audit log is
   intact.
7. Re-check every order that was pending or paid inside the data-loss window: the provider still has those
   payments, and "Re-check with provider" fulfils them correctly.
8. Resume jobs, turn checkout back on if it was on, and record the incident and the data-loss window.
9. Delete the damaged instance only when you are sure nothing more is needed from it.

Test a restore into a throwaway instance from time to time. A backup that has never been restored is unproven.

---

## Data retention

The daily `retention.cleanup` job enforces retention. If the worker is down or paused, nothing is deleted.

| Data | Rule | Configurable |
|---|---|---|
| Case evidence (encrypted text) | Erased once the case's evidence expiry date passes; the case itself stays | `retention.evidence_days` (default 90), applied when the evidence is stored |
| Archived cases | Deleted after the configured days since archiving | `retention.archived_case_days` (default 365) |
| Page views and events | Deleted when older than the configured days | `retention.pageviews_days` (default 400) |
| Sessions | Deleted 30 days after expiry or revocation | fixed |
| Steam sign-in nonces | Deleted after 1 hour | fixed |
| Rate-limit counters | Deleted once their window has passed | fixed |
| Error log | Deleted after 60 days | fixed |
| Finished jobs | Deleted 14 days after finishing | fixed |
| Discarded jobs | Deleted 30 days after creation | fixed |
| Steam profile cache rows | Deleted after 7 days (they stop being served after `retention.cache_minutes`, default 15) | serving window only |
| CS2 server-status snapshots | Deleted after 2 days | fixed |

Not deleted by this job: orders, payment events, entitlements, the audit log (append-only by a database trigger),
player-count history, dead-letter jobs, and `watchlist` items (expired "enhanced" items are removed by
`watchlist.poll`).

To check it ran: `/admin/jobs`, filter by type `retention.cleanup`; the job result lists the number of rows removed
in each category.

---

## IndexNow key

`INDEXNOW_KEY` enables the hourly `seo.indexnow` job, which submits the URLs of published, indexable content
changed since the last run to `api.indexnow.org`, declaring the key location as
`https://cs2police.com/indexnow-key.txt`. That route (`src/app/indexnow-key.txt/route.ts`) serves the configured
key and returns 404 when the variable is unset. Without the variable the job skips.

To rotate: generate a new random key (8–128 hexadecimal characters), update `INDEXNOW_KEY` on the web service and
redeploy, then confirm `https://cs2police.com/indexnow-key.txt` returns the new key. Rejected submissions show up
as `provider` errors for `indexnow` and failed `seo.indexnow` jobs.

## Routine checks

### Weekly

- `/admin/system`: database ping, worker heartbeat alive, errors in the last 24 hours, the error log by kind.
- `/admin/jobs`: no dead-letter jobs, nothing overdue, every schedule ran recently. Retry or discard dead jobs
  after reading their error.
- `/admin/finance`: the reconciliation queue is empty or every entry has a note; `/admin/finance/webhooks` shows
  no unexpected invalid signatures.
- `/admin/abuse` and `/admin/support`: no open item is waiting unanswered; appeals are handled.
- `/admin/cases?signals=1`: review flagged cases.
- `/admin/monitoring`: the watchlist poll ran, no pile of failed notifications.
- `/admin/content?status=REVIEW`: AI news drafts reviewed, published or discarded.
- Render dashboard: the last deploy succeeded and the live commit matches `/api/health`.

### Monthly

- **Backups:** confirm in the Render dashboard that recovery points exist and note the retention window.
- **Database size:** `/admin/system` shows size and row counts. The instance is small; watch `PageView`, `Event`
  and `AuditLog`.
- **Provider usage:** calls and errors for 14 days on `/admin/system`; compare provider bills with
  `alerts.monthly_spend_usd`.
- **Staff review:** `/admin/staff` — remove roles nobody needs, check every staff account has a second factor, and
  skim "Recent privileged actions".
- **Audit log:** filter for `setting.*`, `settings.*`, `user.role_assign`, `staff.2fa_reset`,
  `case.evidence_view` and the export actions; confirm each was expected.
- **Flags:** the overview lists flags that are off; confirm each is off on purpose and that nothing was left on
  after an incident (`flag.jobs_paused`, `flag.news_auto_publish`).
- **Retention:** confirm `retention.cleanup` ran daily.
- **Dependencies:** run `npm audit` and review updates; CI must pass before deploying.
- **Domain and email:** the domain registration at Spaceship is not close to expiry, DNS records are unchanged,
  and the sending domain is still verified in Resend.
- **Alert path:** if a webhook or alert address is configured, confirm the channel still exists.

### Recurring knife and glove giveaways

The giveaway campaign worker stages this month and next month in UTC. Entry windows start on the 1st, 11th and 21st and close when the following window starts. January 2027 keeps its original month-long finale alongside the two shorter draws. Each draw has separate entries, daily tickets and two winners. Staff draw the winners and send congratulations manually. The worker only sends tracked invitations to eligible opted-in entrants from the preceding draw.

Keep the original January finale record as the series template. To suspend a round set it to draft, keeping its slug and record so the scheduler respects the decision. For new artwork add three original 1024 × 504 WebP illustrations under `public/giveaway/YYYY-MM-1.webp`, `-2.webp` and `-3.webp` before the month starts. A missing cover temporarily uses a local color variation. Use `/giveaway?draw=knife-gloves-YYYY-MM-1` for a specific started draw, or `/giveaway` for the current draw.
