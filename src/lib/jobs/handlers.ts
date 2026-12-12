import { createHash } from "node:crypto";
import { db } from "../db";
import { env } from "../env";
import { flag, getSetting } from "../settings";
import { fetchBans, fetchCs2News, fetchCs2PlayerCount } from "../steam/api";
import { banFingerprint, diffBans } from "../watchlist";
import { aiAvailable, aiComplete } from "../ai";
import { sendEmail, sendNotificationEmail } from "../email";
import { PREFERENCES_PATH, oneClickUrl, scopeLabel, unsubscribeUrl } from "../notify/unsubscribe";
import { providerFetch, logError } from "../usage";
import { enqueue, type Handler } from "./queue";
import { purgeGiveawayContactData } from "../giveaway";
import { validateDraft, slugify } from "../news";
import { refreshPrices } from "../prices";
import { snapshotPrices } from "../skins/history";
import { evaluateAlerts } from "../skins/alerts";
import { importCatalog } from "../skins/catalog";
import { discoverInventories, refreshLeaderboard } from "../inventory";
import { syncMatches, syncTeams, syncTournaments } from "../esports/sync";
import { observeRewards } from "../name-rewards";
import { refreshDailySearchSummary } from "../admin/daily-search";
import { toolDiscovery, DISCOVERY_KEY } from "../tool-discovery";
import { submitSitemaps } from "../admin/gsc";
import { runAudit, runAutopilot, runInspection } from "../seo-autopilot";
import { cleanupDemos, processDemo } from "../demo/service";
import { runBriefingJob, runMatchReminderJob, runTrainingReminderJob } from "../notify/jobs";
import { pruneDispatches } from "../notify/dispatch";

const h = (s: string) => createHash("sha256").update(s).digest("hex");

export const handlers: Record<string, Handler> = {
  "news.illustrate": async (payload, job) => {
    try {
      return await (await import("./news-art")).createDailyArtwork(payload);
    } catch (error) {
      // Only record the terminal outcome and HTTP status, never the response or credentials.
      if (job.attempts >= job.maxAttempts) {
        const status = error instanceof Error ? error.message.match(/^Artwork request failed, HTTP (\d{3})$/)?.[1] : undefined;
        console.warn("Daily news artwork failed", JSON.stringify({ jobId: job.id, status: status ?? "unknown" }));
      }
      throw error;
    }
  },
  "metrics.players": async () => {
    const n = await fetchCs2PlayerCount();
    if (n === null) throw new Error("Steam returned no player count");
    await db.metricSnapshot.create({ data: { key: "cs2.players", value: n } });
    return { players: n };
  },

  /** Public ban changes only; slow polling; records observations, never causes. */
  "watchlist.poll": async () => {
    if (!(await flag("flag.watchlist"))) return { skipped: "flag off" };
    if (!env.steamApiKey) return { skipped: "no STEAM_API_KEY" };
    const pollMin = await getSetting("limit.watchlist_poll_minutes");
    const cutoff = new Date(Date.now() - pollMin * 60_000);
    await db.watchlistItem.deleteMany({ where: { expiresAt: { lt: new Date() }, source: "enhanced" } });
    const due = await db.watchlistItem.findMany({ where: { OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: cutoff } }] }, orderBy: { lastCheckedAt: { sort: "asc", nulls: "first" } }, take: 300 });
    const ids = [...new Set(due.map((d) => d.targetSteamId))];
    let changed = 0;
    for (let i = 0; i < ids.length; i += 100) {
      const bans = await fetchBans(ids.slice(i, i + 100));
      for (const b of bans) {
        const fp = banFingerprint(b);
        const watchers = due.filter((d) => d.targetSteamId === b.steamId);
        const prev = watchers.find((w) => w.lastBans)?.lastBans as ReturnType<typeof banFingerprint>;
        const changes = diffBans(prev, fp);
        if (changes) {
          changed++;
          await db.banObservation.create({ data: { steamId: b.steamId, bans: fp as never, changes: changes as never } });
          for (const w of watchers) {
            const rose = (["vac", "game"] as const).some((k) => changes[k] && Number(changes[k].to) > Number(changes[k].from)) || changes.community?.to === true;
            await db.notification.create({
              data: {
                userId: w.userId, type: "ban_change", channel: w.notify ? "email" : "inapp", status: w.notify ? "PENDING" : "SENT", sentAt: w.notify ? null : new Date(),
                subject: rose ? "Ban follow-up: this player now shows a ban" : "Public ban record changed for a watched account",
                body: rose
                  ? `Follow-up for ${w.targetName ?? b.steamId} (${b.steamId}): a public Steam ban appeared (${Object.entries(changes).map(([k, v]) => `${k} ${v.from} → ${v.to}`).join(", ")}). This is the watch from your mass report. We keep checking until it ends.`
                  : `The public Steam ban record for ${w.targetName ?? b.steamId} (${b.steamId}) changed: ${Object.entries(changes).map(([k, v]) => `${k} ${v.from} → ${v.to}`).join(", ")}.`,
              },
            });
          }
        }
        await db.watchlistItem.updateMany({ where: { targetSteamId: b.steamId }, data: { lastBans: fp as never, lastCheckedAt: new Date() } });
      }
      if (i + 100 < ids.length) await new Promise((r) => setTimeout(r, 1000));
    }
    return { checked: ids.length, changed };
  },

  "notifications.deliver": async () => {
    const pending = await db.notification.findMany({ where: { status: "PENDING", channel: "email" }, take: 50, include: { user: true } });
    let sent = 0, skipped = 0, failed = 0;
    for (const n of pending) {
      const prefs = (n.user.notifyPrefs ?? {}) as { email?: boolean };
      if (!n.user.email || !n.user.emailVerifiedAt || prefs.email === false) {
        await db.notification.update({ where: { id: n.id }, data: { status: "SENT", channel: "inapp", sentAt: new Date(), error: "No verified email / opted out: shown in dashboard only" } });
        skipped++; continue;
      }
      // Every notification email carries a one-click unsubscribe (here: all email) and a preferences link.
      const r = await sendNotificationEmail(n.user.email, n.subject, n.body, { unsubscribeUrl: unsubscribeUrl(n.userId, "email"), oneClickUrl: oneClickUrl(n.userId, "email"), preferencesUrl: `${env.origin}${PREFERENCES_PATH}`, label: scopeLabel("email") });
      if (r.status === "SENT") { sent++; await db.notification.update({ where: { id: n.id }, data: { status: "SENT", sentAt: new Date() } }); }
      else if (r.status === "SKIPPED") { skipped++; await db.notification.update({ where: { id: n.id }, data: { status: "SENT", channel: "inapp", sentAt: new Date(), error: r.detail } }); }
      else { failed++; await db.notification.update({ where: { id: n.id }, data: { status: "FAILED", error: r.detail } }); }
    }
    return { sent, skipped, failed };
  },

  /** Official Steam announcements for app 730. Stores source link, date, hash and provenance. */
  "news.fetch": async () => {
    const items = await fetchCs2News(15);
    let fresh = 0;
    for (const it of items) {
      const hash = h(it.title + "\n" + it.contents);
      const existing = await db.sourceItem.findUnique({ where: { feed_externalId: { feed: "steam_730", externalId: it.gid } } });
      if (existing) {
        if (existing.hash !== hash) {
          await db.sourceItem.update({ where: { id: existing.id }, data: { hash, raw: it.contents, title: it.title, fetchedAt: new Date() } });
          // Source changed after we drafted from it: flag derived content for re-review.
          await db.contentItem.updateMany({ where: { sourceHash: existing.hash }, data: { outdatedFlag: "Source post was edited after this article was drafted" } });
        }
        continue;
      }
      const src = await db.sourceItem.create({ data: { feed: "steam_730", externalId: it.gid, url: it.url, title: it.title, publishedAt: new Date(it.date * 1000), hash, raw: it.contents } });
      fresh++;
      if ((await flag("flag.ai_drafts")) && aiAvailable()) await enqueue("news.draft", { sourceItemId: src.id }, { idempotencyKey: `draft:${src.id}`, maxAttempts: 3 });
    }
    return { fetched: items.length, fresh };
  },

  /** AI drafts an original summary strictly from the stored source; a validator gates publication. */
  "news.draft": async (payload) => {
    const src = await db.sourceItem.findUnique({ where: { id: String(payload.sourceItemId) } });
    if (!src) return { skipped: "source missing" };
    const text = src.raw.replace(/\[\/?[a-z0-9*=#:/ ."'-]+\]/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 12000);
    if (text.length < 80) { await db.sourceItem.update({ where: { id: src.id }, data: { state: "IGNORED" } }); return { skipped: "source too short" }; }
    const out = await aiComplete(
      "You write for CS2Police.com, an independent Counter-Strike 2 community site. You are given the full text of one official Valve post. Write an ORIGINAL plain-English summary for players. Rules: use ONLY facts stated in the source; never add numbers, dates, weapon names, map names or changes that are not in the source; if the practical impact is not clear from the source, say that it is not yet clear; do not speculate; do not copy sentences verbatim; no hype. Output strict JSON with keys: title (max 70 chars, descriptive), description (120-155 chars), body (markdown, aim for 300-550 words when the source supports that depth; keep brief notices concise. Explain the practical implications and exactly which mode or audience is affected, with '## What changed' and '## What it means for players' sections and bullet lists).",
      `Source title: ${src.title}\nSource URL: ${src.url}\nPublished: ${src.publishedAt?.toISOString() ?? "unknown"}\n\nSOURCE TEXT:\n${text}`,
    );
    let draft: { title: string; description: string; body: string };
    try { draft = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)); } catch { throw new Error("AI draft was not valid JSON"); }
    const check = validateDraft(draft, text);
    const auto = check.ok && (await flag("flag.news_auto_publish"));
    const slug = `${slugify(draft.title)}-${(src.publishedAt ?? new Date()).toISOString().slice(0, 10)}`;
    const body = `${draft.body.trim()}\n\n## Source\n\nThis summary is based on the official post: [${src.title}](${src.url}). Always check the original for the complete notes.`;
    const item = await db.contentItem.upsert({
      where: { type_slug_locale: { type: "NEWS", slug, locale: "en" } },
      create: { type: "NEWS", slug, title: draft.title.slice(0, 110), description: draft.description.slice(0, 170), body, status: auto ? "PUBLISHED" : "REVIEW", publishedAt: auto ? new Date() : null, category: "patch-notes", sourceUrl: src.url, sourceName: "Valve (Steam announcements)", sourcePublishedAt: src.publishedAt, sourceHash: src.hash, aiGenerated: true, provenance: { model: process.env.AI_MODEL || "claude-sonnet-5-5", validator: check, sourceItemId: src.id } as never },
      update: {},
    });
    await db.sourceItem.update({ where: { id: src.id }, data: { state: "DRAFTED" } });
    if (auto) await enqueue("social.draft", { contentId: item.id }, { idempotencyKey: `social:${item.id}` });
    return { contentId: item.id, validator: check, autoPublished: auto };
  },

  /** Creates social post drafts for the approval queue. Nothing is posted without approved credentials. */
  "social.draft": async (payload) => {
    const c = await db.contentItem.findUnique({ where: { id: String(payload.contentId) } });
    if (!c || c.status !== "PUBLISHED") return { skipped: "not published" };
    const url = `${env.origin}/${c.type === "NEWS" ? "news" : "guides"}/${c.slug}`;
    for (const channel of ["x", "telegram", "discord"]) {
      await db.socialDraft.create({ data: { channel, contentId: c.id, body: `${c.title}\n\n${c.description}\n\n${url}?utm_source=${channel}&utm_medium=social&utm_campaign=news` } });
    }
    return { drafts: 3 };
  },

  "retention.cleanup": async () => {
    const now = new Date();
    const pvDays = await getSetting("retention.pageviews_days");
    const archDays = await getSetting("retention.archived_case_days");
    const [ev, pv, evts, nonce, rl, sess, arch, errs, jobs] = await Promise.all([
      db.case.updateMany({ where: { evidenceExpiresAt: { lt: now }, OR: [{ evidenceEnc: { not: null } }, { evidenceItemsEnc: { not: null } }] }, data: { evidenceEnc: null, evidenceItemsEnc: null } }),
      db.pageView.deleteMany({ where: { ts: { lt: new Date(now.getTime() - pvDays * 86400_000) } } }),
      db.event.deleteMany({ where: { ts: { lt: new Date(now.getTime() - pvDays * 86400_000) } } }),
      db.openIdNonce.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 3600_000) } } }),
      db.rateLimit.deleteMany({ where: { resetAt: { lt: now } } }),
      db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date(now.getTime() - 30 * 86400_000) } }, { revokedAt: { lt: new Date(now.getTime() - 30 * 86400_000) } }] } }),
      db.case.deleteMany({ where: { status: "ARCHIVED", archivedAt: { lt: new Date(now.getTime() - archDays * 86400_000) } } }),
      db.errorLog.deleteMany({ where: { ts: { lt: new Date(now.getTime() - 60 * 86400_000) } } }),
      db.job.deleteMany({ where: { status: "DISCARDED", createdAt: { lt: new Date(now.getTime() - 30 * 86400_000) } } }),
      db.job.deleteMany({ where: { status: "DONE", finishedAt: { lt: new Date(now.getTime() - 14 * 86400_000) } } }),
    ]);
    await db.steamProfileCache.deleteMany({ where: { fetchedAt: { lt: new Date(now.getTime() - 7 * 86400_000) } } });
    await db.inventorySnapshot.deleteMany({ where: { fetchedAt: { lt: new Date(now.getTime() - 7 * 86400_000) } } });
    await db.inventoryValuePoint.deleteMany({ where: { at: { lt: new Date(now.getTime() - 400 * 86400_000) } } });
    await db.metricSnapshot.deleteMany({ where: { key: "cs2.status", ts: { lt: new Date(now.getTime() - 2 * 86400_000) } } });
    await purgeGiveawayContactData(now).catch(() => null); // giveaway emails and trade links, 90 days after the end
    return { evidenceCleared: ev.count, pageviews: pv.count, events: evts.count, nonces: nonce.count, rateLimits: rl.count, sessions: sess.count, archivedCases: arch.count, errors: errs.count, jobs: jobs.count };
  },

  "content.outdated": async () => {
    const old = new Date(Date.now() - 180 * 86400_000);
    const r = await db.contentItem.updateMany({ where: { status: "PUBLISHED", updatedAt: { lt: old }, outdatedFlag: null }, data: { outdatedFlag: "Not reviewed for 180+ days" } });
    return { flagged: r.count };
  },

  "alerts.check": async () => {
    const threshold = await getSetting("alerts.error_rate_threshold");
    const since = new Date(Date.now() - 15 * 60_000);
    const errors = await db.errorLog.count({ where: { ts: { gte: since }, kind: { in: ["api", "provider", "payments", "job_dead"] } } });
    if (errors < threshold) return { errors, alerted: false };
    const hook = await getSetting("alerts.webhook_url");
    const text = `CS2Police alert: ${errors} errors in the last 15 minutes (threshold ${threshold}). See /admin/system.`;
    let alerted = false;
    if (hook && /^https:\/\/(discord\.com|discordapp\.com|hooks\.slack\.com)\//.test(hook)) {
      try { await providerFetch("alert_webhook", hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text, text }) }, { retries: 0 }); alerted = true; } catch {}
    }
    const mail = await getSetting("alerts.email");
    if (mail) { const r = await sendEmail(mail, "CS2Police alert: elevated error rate", text); alerted = alerted || r.status === "SENT"; }
    return { errors, alerted };
  },

  /** IndexNow for supported engines only, and only for changed public URLs. */
  "seo.indexnow": async () => {
    const key = env.indexNowKey;
    if (!key) return { skipped: "INDEXNOW_KEY not configured" };
    const at = new Date();
    const tools = await toolDiscovery();
    const last = await db.setting.findUnique({ where: { key: "seo.indexnow.last" } });
    const since = last ? new Date((last.value as { at: string }).at) : new Date(Date.now() - 86400_000);
    const changed = await db.contentItem.findMany({ where: { status: "PUBLISHED", noindex: false, updatedAt: { gt: since, lte: at } }, select: { type: true, slug: true }, take: 500 });
    const urls = [...new Set([
      ...tools.changed.map((path) => env.origin + path),
      ...changed.map((c) => `${env.origin}/${c.type === "NEWS" ? "news" : "guides"}/${c.slug}`),
    ])];
    if (urls.length) {
      const res = await providerFetch("indexnow", "https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: new URL(env.origin).host, key, keyLocation: `${env.origin}/indexnow-key.txt`, urlList: urls }) }, { retries: 1 });
      console.info("Search discovery IndexNow", JSON.stringify({ status: res.status, total: urls.length, toolPages: tools.changed.length }));
      if (!res.ok) { void logError("provider", `indexnow HTTP ${res.status}`); throw new Error(`IndexNow HTTP ${res.status}`); }
    }
    // Only advance the change baseline after an accepted submission. Retry failures intact.
    const keyLast = "seo.indexnow.last";
    const value = { at: at.toISOString(), submitted: urls.length };
    await db.$transaction([
      db.setting.upsert({ where: { key: keyLast }, create: { key: keyLast, value }, update: { value } }),
      db.setting.upsert({ where: { key: DISCOVERY_KEY }, create: { key: DISCOVERY_KEY, value: tools.snapshot }, update: { value: tools.snapshot } }),
    ]);
    return { submitted: urls.length, toolPages: tools.changed.length };
  },

  /** Daily Google submission, or the explicit request for the refreshed directory. */
  "seo.gsc_sitemaps": async (payload) => {
    const directory = payload?.directory === true;
    const r = await submitSitemaps(directory ? "manual" : "auto", directory);
    if ("skipped" in r) {
      if (directory) console.warn("Search discovery Google", r.skipped);
      return r;
    }
    if (directory) console.info("Search discovery Google", JSON.stringify({
      submitted: r.submitted.map((s) => new URL(s).pathname), failed: r.failed.map((x) => new URL(x.path).pathname),
    }));
    if (r.failed.length && !r.submitted.length) throw new Error(r.failed[0].error);
    return { submitted: r.submitted.length, failed: r.failed.length };
  },

  "seo.inspect": async (payload) => runInspection({ limit: typeof payload?.limit === "number" ? Math.min(Math.max(1, payload.limit), 200) : 30 }),
  "seo.audit": async () => runAudit(),
  "rewards.names": observeRewards,
  "seo.daily_search": refreshDailySearchSummary,
  "seo.autopilot": async () => runAutopilot() as unknown as Record<string, unknown>,

  /** Skinport public price list → ItemPrice. At most one request per run; Skinport allows 8 per 5 minutes. */
  "prices.refresh": async () => {
    if (!(await flag("flag.inventory_lookup"))) return { skipped: "flag off" };
    const r = await refreshPrices();
    // Only after a successful refresh: today's snapshot (first one of the day wins) and one alert evaluation.
    const day = new Date().toISOString().slice(0, 10);
    await enqueue("prices.snapshot", {}, { idempotencyKey: `prices.snapshot:${day}`, maxAttempts: 3 });
    await enqueue("prices.alerts", {}, { idempotencyKey: `prices.alerts:${Date.now()}`, maxAttempts: 2 });
    return r;
  },

  /** Daily price history from the cached prices (no provider call). Skips while prices are stale. */
  "prices.snapshot": async () => snapshotPrices(),

  /** Price alerts against cached prices and snapshots (no provider call). */
  "prices.alerts": async () => evaluateAlerts(),

  /** Vendored skin/sticker catalogue → SkinCatalogItem when its version changed. */
  "catalog.import": async (payload) => importCatalog({ force: payload?.force === true }),

  /** Re-values listed leaderboard accounts sequentially, oldest first; drops private, below-minimum and excluded ones. */
  "inventory.leaderboard_refresh": async () => {
    if (!(await flag("flag.inventory_lookup"))) return { skipped: "flag off" };
    return refreshLeaderboard();
  },

  /** PandaScore → cached esports tables. Never deletes or blanks stored rows; status in Setting esports.status.*. */
  "esports.matches": async () => syncMatches(),
  "esports.tournaments": async () => syncTournaments(),
  "esports.teams": async () => syncTeams(),

  /** Parse one uploaded demo in an isolated child process (time and memory limited); see src/lib/demo/service.ts. */
  "demo.parse": async (payload) => (typeof payload?.id === "string" ? processDemo(payload.id) : { skipped: "no id" }),
  "demo.cleanup": async () => cleanupDemos(),

  /** Rate-limited discovery of public inventories from seed accounts and public friend lists. */
  "inventory.discover": async () => {
    if (!(await flag("flag.inventory_lookup"))) return { skipped: "flag off" };
    if (!(await flag("flag.inventory_discovery"))) return { skipped: "discovery paused" };
    return discoverInventories();
  },

  // ——— Notifications & retention ———
  "notify.briefing": async () => runBriefingJob(),
  "notify.training_reminders": async () => runTrainingReminderJob(),
  "notify.match_reminders": async () => runMatchReminderJob(),
  "notify.prune": async () => ({ removed: await pruneDispatches(30) }),
};
