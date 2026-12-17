import type { Prisma, User } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { env } from "./env";
import { audit } from "./audit";
import { decrypt, randomToken, sha256 } from "./crypto";
import { viewCase } from "./cases";
import { sendEmail } from "./email";
import { rateLimit } from "./ratelimit";
import { HttpError } from "./session";
import { eraseFeedback, exportFeedback } from "./feedback";
import { eraseLibrary, exportLibrary } from "./config-library/server";
import { eraseShares, exportShares } from "./cards/server";
import { eraseCommunity, exportCommunity } from "./community/moderation";

/* ───────────────────────── Notification preferences ───────────────────────── */

export type NotifyPrefs = { email: boolean; banChanges: boolean; productNotices: boolean };
export const PREFS_SCHEMA = z.object({ email: z.boolean(), banChanges: z.boolean(), productNotices: z.boolean() }).strict();

/** Everything is opt-in: a missing or malformed value always reads as "off". */
export function readPrefs(raw: unknown): NotifyPrefs {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { email: o.email === true, banChanges: o.banChanges === true, productNotices: o.productNotices === true };
}

export async function setPrefs(userId: string, prefs: NotifyPrefs): Promise<NotifyPrefs> {
  const clean = readPrefs(prefs);
  await db.user.update({ where: { id: userId }, data: { notifyPrefs: clean } });
  return clean;
}

/* ───────────────────────────────── Sessions ───────────────────────────────── */

/** Coarse, human-readable browser + platform from a user-agent string. Display only, never used for security. */
export function browserFromUa(ua: string | null | undefined): string {
  if (!ua) return "Unknown browser";
  const browser = /Edg(?:e|A|iOS)?\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\/|FxiOS\//.test(ua) ? "Firefox" : /Chrome\/|CriOS\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

export type SessionView = { id: string; createdAt: string; lastSeenAt: string; expiresAt: string; browser: string; current: boolean };

export async function listSessions(userId: string, currentSessionId?: string): Promise<SessionView[]> {
  const rows = await db.session.findMany({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" }, take: 50 });
  return rows.map((s) => ({ id: s.id, createdAt: s.createdAt.toISOString(), lastSeenAt: s.lastSeenAt.toISOString(), expiresAt: s.expiresAt.toISOString(), browser: browserFromUa(s.userAgent), current: s.id === currentSessionId }));
}

/** Object-level check: a session can only be revoked by the user it belongs to. */
export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  const r = await db.session.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "revoked by user" } });
  if (r.count === 0) throw new HttpError(404, "Session not found.", "not_found");
}

/* ─────────────────────────────── Notifications ─────────────────────────────── */

export async function listNotifications(userId: string, take = 50) {
  const rows = await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
  return rows.map((n) => ({ id: n.id, type: n.type, subject: n.subject, body: n.body, read: !!n.readAt, createdAt: n.createdAt.toISOString() }));
}

export async function markNotificationsRead(userId: string, ids: string[] | "all"): Promise<number> {
  const r = await db.notification.updateMany({ where: { userId, readAt: null, ...(ids === "all" ? {} : { id: { in: ids } }) }, data: { readAt: new Date() } });
  return r.count;
}

/* ─────────────────────────────── Saved configs ─────────────────────────────── */

export const SAVED_CONFIG_MAX = 50;
export const SAVED_CONFIG_MAX_BYTES = 8 * 1024;
export const SAVED_CONFIG_SCHEMA = z.object({
  tool: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a tool slug").max(64),
  name: z.string().trim().min(1).max(60),
  data: z.unknown().refine((v) => v !== undefined && v !== null, "is required"),
}).strict();
export type SavedConfigInput = z.infer<typeof SAVED_CONFIG_SCHEMA>;

export async function listSavedConfigs(userId: string) {
  const rows = await db.savedConfig.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: SAVED_CONFIG_MAX });
  return rows.map((c) => ({ id: c.id, tool: c.tool, name: c.name, data: c.data, version: c.version, shared: !!c.shareId, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() }));
}

export async function createSavedConfig(userId: string, input: SavedConfigInput) {
  const p = SAVED_CONFIG_SCHEMA.safeParse(input);
  if (!p.success) throw new HttpError(400, p.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  let serialised: string;
  try { serialised = JSON.stringify(p.data.data); } catch { throw new HttpError(400, "data: must be JSON.", "validation"); }
  if (serialised === undefined || Buffer.byteLength(serialised, "utf8") > SAVED_CONFIG_MAX_BYTES) throw new HttpError(413, "That configuration is too large to save (8 KB maximum).", "too_large");
  const n = await db.savedConfig.count({ where: { userId } });
  if (n >= SAVED_CONFIG_MAX) throw new HttpError(409, `You can keep up to ${SAVED_CONFIG_MAX} saved configurations. Delete one to save another.`, "saved_config_limit");
  const c = await db.savedConfig.create({ data: { userId, tool: p.data.tool, name: p.data.name, data: JSON.parse(serialised) as Prisma.InputJsonValue } });
  return { id: c.id, tool: c.tool, name: c.name, data: c.data, createdAt: c.createdAt.toISOString() };
}

/** Object-level check: the row is only ever matched together with its owner id. */
export async function deleteSavedConfig(userId: string, id: string): Promise<void> {
  const r = await db.savedConfig.deleteMany({ where: { id, userId } });
  if (r.count === 0) throw new HttpError(404, "Saved configuration not found.", "not_found");
}

/* ──────────────────────────── Optional verified email ──────────────────────────── */

export const EMAIL_SCHEMA = z.object({ email: z.email().max(200) }).strict();
const VERIFY_TTL_MS = 24 * 3600_000;

export type EmailRequestResult = { status: "SENT" | "SKIPPED" | "FAILED"; message: string };

/**
 * Starts verification of an optional email address. The address only becomes the account's
 * verified email after the emailed link is opened. If delivery is not enabled we say so and
 * create no verification the user could never complete.
 */
export async function requestEmailVerification(user: Pick<User, "id" | "email" | "emailVerifiedAt">, rawEmail: string): Promise<EmailRequestResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_SCHEMA.safeParse({ email }).success) throw new HttpError(400, "Enter a valid email address.", "validation");
  if (user.emailVerifiedAt && user.email === email) throw new HttpError(409, "That address is already verified on your account.", "already_verified");
  const rl = await rateLimit(`email-verify:${user.id}`, 3, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many verification requests. Try again in an hour.", "rate_limited");

  const token = randomToken(32);
  await db.emailVerification.deleteMany({ where: { userId: user.id, usedAt: null } });
  const ev = await db.emailVerification.create({ data: { userId: user.id, email, tokenHash: sha256(token), expiresAt: new Date(Date.now() + VERIFY_TTL_MS) } });
  const link = `${env.origin}/api/account/email/verify?token=${encodeURIComponent(token)}`;
  const r = await sendEmail(email, "Confirm your email address for CS2Police", `Someone signed in with Steam on CS2Police asked to add this email address to their account.\n\nConfirm it by opening this link within 24 hours:\n${link}\n\nIf this was not you, ignore this message and nothing will change.`);

  if (r.status === "SENT") {
    // Keep an existing verified address in place until the new one is confirmed.
    if (!user.emailVerifiedAt) await db.user.update({ where: { id: user.id }, data: { email, emailVerifiedAt: null } });
    return { status: "SENT", message: `We sent a verification link to ${email}. It expires in 24 hours.` };
  }
  await db.emailVerification.delete({ where: { id: ev.id } }).catch(() => {});
  if (r.status === "SKIPPED") return { status: "SKIPPED", message: "Email delivery is not enabled yet — your address was not saved as verified." };
  return { status: "FAILED", message: "The verification email could not be sent, so your address was not saved. Please try again later." };
}

/** Consumes a verification token exactly once. Returns the user id on success, null otherwise. */
export async function verifyEmailToken(token: string): Promise<string | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  const ev = await db.emailVerification.findUnique({ where: { tokenHash: sha256(token) } });
  if (!ev || ev.usedAt || ev.expiresAt < new Date()) return null;
  const user = await db.user.findUnique({ where: { id: ev.userId } });
  if (!user || user.state !== "ACTIVE") return null;
  const claimed = await db.emailVerification.updateMany({ where: { id: ev.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return null;
  await db.user.update({ where: { id: user.id }, data: { email: ev.email, emailVerifiedAt: new Date() } });
  return user.id;
}

export async function removeEmail(userId: string): Promise<void> {
  await db.$transaction([
    db.emailVerification.deleteMany({ where: { userId } }),
    db.user.update({ where: { id: userId }, data: { email: null, emailVerifiedAt: null } }),
  ]);
}

export async function pendingEmail(userId: string): Promise<string | null> {
  const ev = await db.emailVerification.findFirst({ where: { userId, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { expiresAt: "desc" } });
  return ev?.email ?? null;
}

/* ───────────────────────────────── Data export ───────────────────────────────── */

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const num = (d: { toString(): string } | null | undefined) => (d === null || d === undefined ? null : d.toString());

/**
 * Everything we hold that is linked to one account, as plain JSON.
 * Never includes secrets: no session tokens or their hashes, no TOTP material, no IP hashes,
 * no verification tokens and no internal staff notes.
 */
export async function exportUserData(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(404, "Account not found.", "not_found");
  const nameReward = await db.nameRewardMember.findUnique({ where: { userId }, select: {
    enrolledAt: true, checkedAt: true, observation: true, progressMs: true, completedCycles: true,
    claims: { select: { cycle: true, earnedAt: true, requestedAt: true, deliveredAt: true, offerId: true, skin: true, steamPriceCents: true, priceDate: true } },
    earnedAt: true, requestedAt: true,
    deliveredAt: true, offerId: true, skin: true, steamPriceCents: true, priceDate: true,
  } });
  const inventoryLeaderboard = await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: user.steamId } });
  const inventoryExclusion = await db.inventoryExclusion.findUnique({ where: { steamId: user.steamId } });
  const [cases, watchlist, orders, entitlements, notifications, tickets, savedConfigs, sessions, abuseReports, pageViews, events] = await Promise.all([
    db.case.findMany({ where: { reporterId: userId }, orderBy: { createdAt: "asc" } }),
    db.watchlistItem.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.order.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.entitlement.findMany({ where: { userId }, orderBy: { startsAt: "asc" } }),
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.ticket.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { messages: { orderBy: { createdAt: "asc" } } } }),
    db.savedConfig.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.session.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.abuseReport.findMany({ where: { reporterUserId: userId }, orderBy: { createdAt: "asc" } }),
    db.pageView.findMany({ where: { userId }, orderBy: { ts: "desc" }, take: 5000, select: { ts: true, path: true, device: true, locale: true, country: true } }),
    db.event.findMany({ where: { userId }, orderBy: { ts: "desc" }, take: 5000, select: { ts: true, name: true, tool: true } }),
  ]);
  const casePublicId = new Map(cases.map((c) => [c.id, c.publicId]));
  const [widgets, apiKeys, matches, coach, favorites] = await Promise.all([
    db.widget.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { loads: { orderBy: { day: "asc" } } } }),
    db.apiKey.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.matchRecord.findMany({ where: { userId }, orderBy: { playedAt: "asc" } }),
    db.coachMessage.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.userFavorite.findMany({ where: { userId }, orderBy: [{ kind: "asc" }, { position: "asc" }] }),
  ]);
  const demoAnalyses = await db.demoAnalysis.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  const [trainingResults, achievements, trainingProfile] = await Promise.all([
    db.trainingResult.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.achievement.findMany({ where: { userId }, orderBy: { unlockedAt: "asc" } }),
    db.trainingProfile.findUnique({ where: { userId } }),
  ]);
  const feedback = await exportFeedback(userId);
  const [configLibrary, shareCards] = await Promise.all([exportLibrary(userId), exportShares(userId)]);
  const [notifySetting, notifyTopics, pushSubs, dispatches, follows] = await Promise.all([
    db.notificationSetting.findUnique({ where: { userId } }),
    db.notificationTopicPref.findMany({ where: { userId }, orderBy: { topic: "asc" } }),
    db.pushSubscription.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.notificationDispatch.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.esportsFollow.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
  ]);
  const [skinLists, portfolio, priceAlerts, valueHistory] = await Promise.all([
    db.skinListItem.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.portfolioHolding.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.priceAlert.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.inventoryValuePoint.findMany({ where: { steamId: user.steamId }, orderBy: { at: "asc" } }),
  ]);
  const community = await exportCommunity(userId);

  return {
    nameReward,
    export: {
      generatedAt: new Date().toISOString(),
      service: "CS2Police.com",
      format: 1,
      notes: [
        "This file contains the data linked to your CS2Police account.",
        "Case notes and evidence entries are stored encrypted and are decrypted here for you only.",
        "Secrets are never exported: session tokens, two-factor material, verification tokens and IP hashes are excluded.",
        "Usage records are limited to the most recent 5,000 page views and 5,000 tool events recorded while you were signed in.",
      ],
    },
    profile: {
      id: user.id, steamId: user.emailLogin ? null : user.steamId, personaName: user.personaName, avatarUrl: user.avatarUrl, profileUrl: user.profileUrl,
      email: user.email, emailVerifiedAt: iso(user.emailVerifiedAt), role: user.role, state: user.state,
      restrictReporting: user.restrictReporting, restrictCheckout: user.restrictCheckout, accountFlags: user.riskFlags,
      locale: user.locale, country: user.country,
      acquisition: { channel: user.acquisitionChannel, utmSource: user.utmSource, utmMedium: user.utmMedium, utmCampaign: user.utmCampaign },
      consent: user.consent, notificationPreferences: readPrefs(user.notifyPrefs), twoFactorEnabled: !!user.totpEnabledAt,
      createdAt: iso(user.createdAt), lastLoginAt: iso(user.lastLoginAt), lastActiveAt: iso(user.lastActiveAt),
    },
    cases: cases.map((c) => {
      const v = viewCase(c);
      return {
        publicId: v.publicId, targetSteamId: v.targetSteamId, targetName: v.targetName, reason: v.reason, reasonLabel: v.reasonLabel,
        matchContext: v.matchContext, notes: v.evidence, evidenceItems: decryptItems(c.evidenceItemsEnc, c.evidenceExpiresAt), evidenceExpiresAt: v.evidenceExpiresAt,
        status: v.status, statusLabel: v.statusLabel, enhanced: v.enhanced, createdAt: v.createdAt, updatedAt: iso(c.updatedAt),
        submittedMarkedAt: v.submittedMarkedAt, archivedAt: v.archivedAt, removedAt: iso(c.removedAt), removedReason: c.removedReason,
      };
    }),
    favorites: favorites.map((f) => ({ kind: f.kind, ref: f.ref, position: f.position, createdAt: iso(f.createdAt) })),
    watchlist: watchlist.map((w) => ({ targetSteamId: w.targetSteamId, targetName: w.targetName, source: w.source, notify: w.notify, lastBans: w.lastBans, lastCheckedAt: iso(w.lastCheckedAt), expiresAt: iso(w.expiresAt), createdAt: iso(w.createdAt) })),
    orders: orders.map((o) => ({ publicId: o.publicId, product: o.product, case: o.caseId ? casePublicId.get(o.caseId) ?? null : null, priceUsd: (o.priceUsdCents / 100).toFixed(2), status: o.status, payCurrency: o.payCurrency, payAmount: num(o.payAmount), actuallyPaid: num(o.actuallyPaid), transactionId: o.txId, createdAt: iso(o.createdAt), confirmedAt: iso(o.confirmedAt) })),
    predictions: await db.predictionRead.findMany({ where: { userId }, select: { matchId: true, forecast: true, openedAt: true } }),
    entitlements: entitlements.map((e) => ({ product: e.product, source: e.source, case: e.caseId ? casePublicId.get(e.caseId) ?? null : null, reason: e.reason, startsAt: iso(e.startsAt), expiresAt: iso(e.expiresAt), revokedAt: iso(e.revokedAt), revokeReason: e.revokeReason })),
    notifications: notifications.map((n) => ({ type: n.type, channel: n.channel, subject: n.subject, body: n.body, status: n.status, createdAt: iso(n.createdAt), sentAt: iso(n.sentAt), readAt: iso(n.readAt) })),
    tickets: tickets.map((t) => ({ reference: t.publicId, category: t.category, subject: t.subject, status: t.status, email: t.email, createdAt: iso(t.createdAt), updatedAt: iso(t.updatedAt), messages: t.messages.map((m) => ({ fromStaff: m.fromStaff, body: m.body, createdAt: iso(m.createdAt) })) })),
    abuseReports: abuseReports.map((r) => ({ subjectType: r.subjectType, subjectRef: r.subjectRef, message: r.message, contactEmail: r.contactEmail, status: r.status, createdAt: iso(r.createdAt) })),
    savedConfigs: savedConfigs.map((c) => ({ tool: c.tool, name: c.name, data: c.data, version: c.version, shared: !!c.shareId, createdAt: iso(c.createdAt), updatedAt: iso(c.updatedAt) })),
    widgets: widgets.map((w) => ({ publicId: w.publicId, tool: w.toolSlug, name: w.name, siteDomain: w.siteDomain, createdAt: iso(w.createdAt), disabledAt: iso(w.disabledAt), disabledReason: w.disabledReason, loads: w.loads.map((l) => ({ day: l.day.toISOString().slice(0, 10), referringHost: l.refHost, loads: l.loads })) })),
    // API keys: the key itself and its hash are secrets and are never exported.
    apiKeys: apiKeys.map((k) => ({ name: k.name, prefix: `cs2p_${k.prefix}`, createdAt: iso(k.createdAt), lastUsedAt: iso(k.lastUsedAt), revokedAt: iso(k.revokedAt), requestsTotal: k.requestsTotal })),
    inventoryLeaderboard: inventoryLeaderboard ? { steamId: inventoryLeaderboard.steamId, personaName: inventoryLeaderboard.personaName, country: inventoryLeaderboard.country, totalUsd: (inventoryLeaderboard.totalUsdCents / 100).toFixed(2), itemCount: inventoryLeaderboard.itemCount, joinedAt: iso(inventoryLeaderboard.joinedAt), updatedAt: iso(inventoryLeaderboard.updatedAt), hiddenAt: iso(inventoryLeaderboard.hiddenAt), hiddenReason: inventoryLeaderboard.hiddenReason } : null,
    inventoryLeaderboardExclusion: inventoryExclusion ? { reason: inventoryExclusion.reason, source: inventoryExclusion.source, createdAt: iso(inventoryExclusion.createdAt) } : null,
    matchReviews: matches.map((m) => ({ playedAt: iso(m.playedAt), map: m.map, mode: m.mode, result: m.result, roundsWon: m.roundsWon, roundsLost: m.roundsLost, kills: m.kills, deaths: m.deaths, assists: m.assists, damage: m.damage, kastRounds: m.kastRounds, headshots: m.headshots, mistakes: m.mistakes, notes: m.notes, source: m.source, createdAt: iso(m.createdAt) })),
    coachHistory: coach.map((c) => ({ question: c.question, answer: c.answer, createdAt: iso(c.createdAt) })),
    // Derived statistics only: the demo files themselves are never stored.
    demoAnalyses: demoAnalyses.map((d) => ({ fileName: d.fileName, sizeBytes: d.sizeBytes, status: d.status, error: d.error, map: d.map, rounds: d.rounds, scoreOwn: d.scoreOwn, scoreOpp: d.scoreOpp, ownFound: d.ownFound, result: d.result, createdAt: iso(d.createdAt), finishedAt: iso(d.finishedAt) })),
    training: {
      results: trainingResults.map((r) => ({ kind: r.kind, score: r.score, durationMs: r.durationMs, detail: r.detail, createdAt: iso(r.createdAt), hiddenFromLeaderboardAt: iso(r.hiddenAt) })),
      achievements: achievements.map((a) => ({ key: a.key, unlockedAt: iso(a.unlockedAt) })),
      leaderboardOptIn: trainingProfile?.leaderboardOptIn ?? false,
      weeklyGoal: trainingProfile?.weeklyGoal ?? null,
    },
    feedback,
    configLibrary,
    // Share links are listed without their tokens (a token is a bearer link).
    shareCards,
    notificationSettings: {
      settings: notifySetting ? { timezone: notifySetting.timezone, inApp: notifySetting.inAppEnabled, email: notifySetting.emailEnabled, push: notifySetting.pushEnabled, briefingHour: notifySetting.briefingHour, briefingSubjects: notifySetting.briefingSubjects, trainingTime: notifySetting.trainingTime, matchLeadMinutes: notifySetting.matchLeadMinutes, updatedAt: iso(notifySetting.updatedAt) } : null,
      topics: notifyTopics.map((t) => ({ topic: t.topic, inApp: t.inApp, email: t.email, push: t.push, updatedAt: iso(t.updatedAt) })),
      // The push endpoint and its encryption keys address your device; they are not exported.
      pushDevices: pushSubs.map((p) => ({ browser: browserFromUa(p.userAgent), createdAt: iso(p.createdAt), lastSuccessAt: iso(p.lastSuccessAt) })),
      scheduledSends: dispatches.map((d) => ({ topic: d.topic, key: d.key.replace(`:${userId}`, ""), status: d.status, createdAt: iso(d.createdAt) })),
    },
    esportsFollows: follows.map((f) => ({ kind: f.kind, pandascoreId: f.refId, createdAt: iso(f.createdAt) })),
    skinIntelligence: {
      lists: skinLists.map((l) => ({ list: l.kind === "wish" ? "wishlist" : "watchlist", marketHashName: l.marketHashName, targetUsd: l.targetUsdCents === null ? null : (l.targetUsdCents / 100).toFixed(2), note: l.note, createdAt: iso(l.createdAt) })),
      portfolio: portfolio.map((h) => ({ marketHashName: h.marketHashName, quantity: h.quantity, unitCostUsd: (h.unitCostUsdCents / 100).toFixed(2), acquiredAt: iso(h.acquiredAt), soldAt: iso(h.soldAt), saleUnitUsd: h.saleUnitUsdCents === null ? null : (h.saleUnitUsdCents / 100).toFixed(2), saleFeesUsd: h.saleFeesUsdCents === null ? null : (h.saleFeesUsdCents / 100).toFixed(2), note: h.note, createdAt: iso(h.createdAt) })),
      priceAlerts: priceAlerts.map((a) => ({ kind: a.kind, marketHashName: a.marketHashName, thresholdUsd: a.thresholdUsdCents === null ? null : (a.thresholdUsdCents / 100).toFixed(2), pct: a.pct, window: a.window, direction: a.direction, email: a.email, active: a.active, lastFiredAt: iso(a.lastFiredAt), createdAt: iso(a.createdAt) })),
      inventoryValueHistory: valueHistory.map((v) => ({ at: iso(v.at), totalUsd: (v.totalUsdCents / 100).toFixed(2), itemCount: v.itemCount, pricedCount: v.pricedCount, source: v.source, pricesAsOf: iso(v.priceAsOf) })),
    },
    // Team Finder listing, contact requests, blocks, teams and tournaments.
    community,
    sessions: sessions.map((s) => ({ createdAt: iso(s.createdAt), lastSeenAt: iso(s.lastSeenAt), expiresAt: iso(s.expiresAt), revokedAt: iso(s.revokedAt), revokedReason: s.revokedReason, userAgent: s.userAgent, browser: browserFromUa(s.userAgent) })),
    usage: {
      pageViews: pageViews.map((p) => ({ at: iso(p.ts), path: p.path, device: p.device, locale: p.locale, country: p.country })),
      toolEvents: events.map((e) => ({ at: iso(e.ts), name: e.name, tool: e.tool })),
    },
  };
}

function decryptItems(blob: string | null, expiresAt: Date | null): unknown[] {
  if (!blob || (expiresAt && expiresAt <= new Date())) return [];
  try { const v = JSON.parse(decrypt(blob)) as unknown; return Array.isArray(v) ? v : []; } catch { return []; }
}

/* ─────────────────────────────── Account deletion ─────────────────────────────── */

export const DELETE_CONFIRM_PHRASE = "DELETE MY ACCOUNT";

export type DeleteAccountOptions = {
  /** Allow deleting an OWNER (never set by the self-service path). */
  allowOwner?: boolean;
};

export type DeleteAccountResult = { userId: string; removed: { sessionsRevoked: number; cases: number; watchlist: number; savedConfigs: number; notifications: number; entitlementsRevoked: number } };

/**
 * Self-service account deletion. Mirrors the staff deletion in `src/lib/admin/users.ts` (deleteUser) so that
 * a deleted account looks the same whichever way it was deleted:
 *
 * Removed: cases (with encrypted notes/evidence), watchlist, saved configs, notifications, email verifications.
 * Sessions are revoked and stripped of browser/IP-hash details. The user's own support messages are blanked and
 * the contact address removed. Abuse reports and usage records lose the link to the account.
 * Kept: orders and payment events (accounting), with their entitlements revoked.
 * The User row is anonymised and marked DELETED. Its SteamID stays on the row because sign-in uses it to
 * refuse silently re-creating a deleted account.
 */
export async function deleteAccount(userId: string, opts: DeleteAccountOptions = {}): Promise<DeleteAccountResult> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.state === "DELETED") throw new HttpError(404, "Account not found.", "not_found");
  if (user.isSuperAdmin) throw new HttpError(403, "The super-administrator account cannot be deleted.", "owner_cannot_delete");
  if (user.role === "OWNER" && !opts.allowOwner) {
    throw new HttpError(403, "The owner account cannot delete itself: the service must always have an owner. Transfer ownership to another staff member first, then delete this account.", "owner_cannot_delete");
  }
  const now = new Date();

  return db.$transaction(async (tx) => {
    const sessions = await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now, revokedReason: "account deleted" } });
    await tx.session.updateMany({ where: { userId }, data: { userAgent: null, ipHash: null } });
    const cases = await tx.case.deleteMany({ where: { reporterId: userId } });
    const watchlist = await tx.watchlistItem.deleteMany({ where: { userId } });
    const savedConfigs = await tx.savedConfig.deleteMany({ where: { userId } });
    await tx.matchRecord.deleteMany({ where: { userId } });
    await tx.coachMessage.deleteMany({ where: { userId } });
    await tx.demoAnalysis.deleteMany({ where: { userId } }); // temp files of queued demos are removed by demo.cleanup
    await tx.userFavorite.deleteMany({ where: { userId } });
    await tx.dashboardLayout.deleteMany({ where: { userId } });
    // Votes and ratings go; unreviewed suggestions go; public roadmap items stay without any link to the account.
    await eraseFeedback(tx, userId);
    // Published library configs (with their ratings/favourites/reports), the user's own ratings and favourites, and share links.
    await eraseLibrary(tx, userId);
    await eraseShares(tx, userId);
    // Team Finder listing, contact requests, blocks, team memberships and unfinished tournaments they organized.
    await eraseCommunity(tx, userId);
    await tx.nameRewardClaim.updateMany({ where: { member: { userId }, tradeUrlEnc: { not: null } }, data: { tradeUrlEnc: null } });
    await tx.nameRewardMember.updateMany({ where: { userId }, data: { userId: null, tradeUrlEnc: null, nextCheckAt: null, revision: { increment: 1 } } });
    await tx.giveawayEntry.deleteMany({ where: { userId } }); // giveaway entry with its encrypted email and trade link
    // A deleted account must not reappear on the public inventory leaderboard through discovery.
    await tx.inventoryExclusion.upsert({ where: { steamId: user.steamId }, create: { steamId: user.steamId, reason: "CS2Police account deleted", source: "system", by: userId }, update: {} });
    await tx.inventoryLeaderboardEntry.deleteMany({ where: { OR: [{ userId }, { steamId: user.steamId }] } });
    await tx.inventorySnapshot.deleteMany({ where: { steamId: user.steamId } });
    await tx.inventoryCrawlQueue.deleteMany({ where: { steamId: user.steamId } });
    // Skin Intelligence: value history (by SteamID), watchlist/wishlist, portfolio and price alerts.
    await tx.inventoryValuePoint.deleteMany({ where: { steamId: user.steamId } });
    await tx.priceAlert.deleteMany({ where: { userId } });
    await tx.skinListItem.deleteMany({ where: { userId } });
    await tx.portfolioHolding.deleteMany({ where: { userId } });
    const notifications = await tx.notification.deleteMany({ where: { userId } });
    await tx.emailVerification.deleteMany({ where: { userId } });
    // Widgets (their load counts cascade) and developer API keys go with the account.
    await tx.predictionRead.deleteMany({ where: { userId } });
    await tx.widget.deleteMany({ where: { userId } });
    await tx.apiKey.deleteMany({ where: { userId } });
    // Training Academy history, achievements and leaderboard opt-in go with the account.
    await tx.trainingResult.deleteMany({ where: { userId } });
    await tx.achievement.deleteMany({ where: { userId } });
    await tx.trainingProfile.deleteMany({ where: { userId } });
    // Notification settings, push subscriptions, the send ledger and esports follows go with the account.
    await tx.notificationSetting.deleteMany({ where: { userId } });
    await tx.notificationTopicPref.deleteMany({ where: { userId } });
    await tx.pushSubscription.deleteMany({ where: { userId } });
    await tx.notificationDispatch.deleteMany({ where: { userId } });
    await tx.esportsFollow.deleteMany({ where: { userId } });
    // Support history: contact address and the user's own message text are removed; staff replies stay for the record.
    await tx.ticketMessage.updateMany({ where: { ticket: { userId }, fromStaff: false }, data: { body: "[removed: account deleted]" } });
    await tx.ticket.updateMany({ where: { userId }, data: { email: null } });
    await tx.abuseReport.updateMany({ where: { reporterUserId: userId }, data: { reporterUserId: null, contactEmail: null } });
    await tx.pageView.updateMany({ where: { userId }, data: { userId: null } });
    await tx.event.updateMany({ where: { userId }, data: { userId: null } });
    await tx.translationReview.updateMany({ where: { reviewerId: userId }, data: { reviewerId: null, reviewerName: null } }); // reviewer attribution on translation approvals
    const entitlements = await tx.entitlement.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now, revokeReason: "account deleted" } });
    await tx.user.update({
      where: { id: userId },
      data: {
        personaName: "Deleted user", avatarUrl: null, profileUrl: null, email: null, emailLogin: null, emailVerifiedAt: null, role: "USER", state: "DELETED", deletedAt: now, suspendedReason: null,
        utmSource: null, utmMedium: null, utmCampaign: null, riskFlags: [], consent: {}, notifyPrefs: {}, totpSecretEnc: null, totpEnabledAt: null,
      },
    });
    const removed = { sessionsRevoked: sessions.count, cases: cases.count, watchlist: watchlist.count, savedConfigs: savedConfigs.count, notifications: notifications.count, entitlementsRevoked: entitlements.count };
    await audit({ actorId: userId, actorRole: user.role, action: "user.self_delete", subjectType: "User", subjectId: userId, before: { state: user.state, role: user.role }, after: { state: "DELETED", removed, ordersKept: true }, reason: "self-service account deletion" }, tx);
    return { userId, removed };
  });
}
