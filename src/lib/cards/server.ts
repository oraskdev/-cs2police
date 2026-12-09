/**
 * Share cards (server side). Every builder reads only the requesting owner's own rows. A share link stores a snapshot
 * of exactly what the card shows behind an unguessable token; revoking it makes the page and the image 404 at once.
 */
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { configText, isTextConfig } from "@/lib/config-vault";
import { crosshairFromText, guessType, statements, TYPE_LABEL } from "@/lib/config-library/shared";
import { loadRecords } from "@/lib/training/server";
import { personalBests, streaks, trainingDays, utcDay, weeklySeries, weeklyGoalProgress } from "@/lib/training/stats";
import { ACHIEVEMENTS } from "@/lib/training/achievements";
import { KIND_LABEL as TRAINING_LABEL, TRAINING_KINDS, formatScore, type TrainingKind } from "@/lib/training/kinds";
import { getProfile } from "@/lib/training/server";
import { MAP_LABEL, matchStats } from "@/lib/match-review";
import { STYLE_NAMES, decodeShareCode, normalizeCrosshair } from "@/tools/config/crosshair.logic";
import { parseConfig } from "@/tools/config/diff.logic";
import { ACTIVE_CARDS_MAX, KIND_LABEL, TOKEN_RE, isCardKind, sanitizeCard, type CardData, type CardKind, type CardOptions } from "./types";

const fmtDay = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const notFound = (what: string) => new HttpError(404, `${what} not found.`, "not_found");

/** Builds the card for one of the owner's own items. Throws 404 for anything that is not theirs. */
export async function buildCard(userId: string, kind: CardKind, ref: string | null, opts: CardOptions = {}): Promise<CardData> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { personaName: true, steamId: true } });
  if (!user) throw notFound("Account");
  const owner = opts.showName ? user.personaName : null;
  let card: CardData;

  switch (kind) {
    case "training_record": {
      if (!(TRAINING_KINDS as readonly string[]).includes(ref ?? "")) throw notFound("Training record");
      const k = ref as TrainingKind;
      const pb = personalBests(await loadRecords(userId)).find((p) => p.kind === k);
      if (!pb) throw notFound("Training record");
      card = {
        kind, eyebrow: "Personal record", title: TRAINING_LABEL[k], owner, source: "Recorded in the CS2Police Training Academy",
        stats: [
          { label: "Personal best", value: formatScore(k, pb.best) },
          { label: "Set on", value: fmtDay(pb.at) },
          { label: "Sessions", value: String(pb.sessions) },
          ...(pb.previousBest !== null ? [{ label: "Previous best", value: formatScore(k, pb.previousBest) }] : []),
        ],
      };
      break;
    }
    case "training_progress": {
      const recs = await loadRecords(userId);
      if (!recs.length) throw notFound("Training history");
      const today = utcDay(Date.now());
      const s = streaks(trainingDays(recs), today);
      const goal = weeklyGoalProgress(recs, today, (await getProfile(userId)).weeklyGoal);
      card = {
        kind, eyebrow: "Training progress", title: "Training Academy progress", owner, source: "Recorded in the CS2Police Training Academy",
        stats: [
          { label: "Sessions", value: String(recs.length) },
          { label: "Current streak", value: `${s.current} day${s.current === 1 ? "" : "s"}` },
          { label: "Longest streak", value: `${s.longest} day${s.longest === 1 ? "" : "s"}` },
          { label: "This week", value: `${goal.done} / ${goal.goal}` },
        ],
        bars: weeklySeries(recs, today, 8).map((b) => ({ label: b.label, value: b.count })),
        footnote: "Sessions per week, last 8 weeks",
      };
      break;
    }
    case "achievement": {
      const a = ACHIEVEMENTS.find((x) => x.key === ref);
      const row = a ? await db.achievement.findUnique({ where: { userId_key: { userId, key: a.key } } }) : null;
      if (!a || !row) throw notFound("Achievement");
      card = { kind, eyebrow: "Achievement unlocked", title: a.title, owner, source: "Practice achievement · CS2Police Training Academy", stats: [{ label: "Unlocked", value: fmtDay(row.unlockedAt) }], lines: [a.description] };
      break;
    }
    case "match": {
      const m = ref ? await db.matchRecord.findFirst({ where: { id: ref, userId } }) : null;
      if (!m) throw notFound("Match");
      const st = matchStats(m);
      // Only the owner's own figures: never notes, mistake tags, teammates or opponents.
      card = {
        kind, eyebrow: "Match statistics", title: `${MAP_LABEL[m.map as keyof typeof MAP_LABEL] ?? m.map} · ${st.result === "win" ? "Win" : st.result === "loss" ? "Loss" : "Tie"} ${m.roundsWon}–${m.roundsLost}`, owner,
        source: m.source === "manual" ? "Manual entry by the player" : `Source: ${m.source}`,
        stats: [
          { label: "K / D / A", value: `${m.kills} / ${m.deaths} / ${m.assists}` },
          ...(st.adr !== null ? [{ label: "ADR", value: String(st.adr) }] : []),
          ...(st.hsPct !== null ? [{ label: "Headshot %", value: `${st.hsPct}%` }] : []),
          ...(st.kast !== null ? [{ label: "KAST", value: `${st.kast}%` }] : []),
          ...(st.adr === null && st.kd !== null ? [{ label: "K/D", value: String(st.kd) }] : []),
        ],
        footnote: `${m.mode} · ${fmtDay(m.playedAt)}`,
      };
      break;
    }
    case "inventory": {
      const s = await db.inventorySnapshot.findUnique({ where: { steamId: user.steamId } });
      if (!s) throw notFound("Inventory valuation (value your inventory first)");
      const top = (s.topItems as unknown as { name: string }[]).slice(0, 3).map((t) => t.name);
      card = {
        kind, eyebrow: "Inventory summary", title: `Estimated value $${(s.totalUsdCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, owner,
        source: "Estimate from market prices", steamId: opts.showSteamId ? user.steamId : null,
        stats: [
          { label: "Items", value: String(s.itemCount) },
          { label: "Priced items", value: String(s.pricedCount) },
          { label: "Prices as of", value: fmtDay(s.priceAsOf) },
        ],
        lines: top.length ? ["Most valuable:", ...top] : undefined,
        footnote: "Not an offer or appraisal",
      };
      break;
    }
    case "crosshair":
    case "config": {
      if (kind === "crosshair" && ref && /^CS/.test(ref)) {
        const fromCode = crosshairCodeCard(ref);
        if (!fromCode) throw notFound("Crosshair");
        card = { ...fromCode, owner };
        break;
      }
      const c = ref ? await db.savedConfig.findFirst({ where: { id: ref, userId } }) : null;
      if (!c || !isTextConfig(c.data)) throw notFound("Saved config");
      const text = configText(c.data);
      if (kind === "crosshair") {
        const x = crosshairFromText(text);
        if (!x) throw new HttpError(409, "This config has no crosshair we can draw (it needs current CS2 crosshair commands or a share code).", "no_crosshair");
        card = { ...crosshairCard(x, c.name), owner };
      } else card = { ...configCard(c.name, text, null), owner };
      break;
    }
  }
  return sanitizeCard(card);
}

export function crosshairCard(x: ReturnType<typeof normalizeCrosshair>, title: string): CardData {
  return {
    kind: "crosshair", eyebrow: "Crosshair", title, crosshair: x, source: "Drawn from the crosshair settings",
    stats: [
      { label: "Style", value: STYLE_NAMES[x.style] ?? String(x.style) },
      { label: "Length / thickness", value: `${x.length} / ${x.thickness} px` },
      { label: "Gap", value: `${x.gap} px` },
      { label: "Colour", value: `${x.red}, ${x.green}, ${x.blue}` },
    ],
  };
}

export function crosshairCodeCard(code: string): CardData | null {
  const d = decodeShareCode(code);
  if (!d.ok || !("crosshair" in d)) return null;
  return { ...crosshairCard(normalizeCrosshair(d.crosshair), "CS2 crosshair"), footnote: code.length <= 60 ? code : undefined };
}

/** A config card: name, type and a short excerpt of real commands. Used for vault and library configs. */
export function configCard(name: string, text: string, creator: string | null, type?: string): CardData {
  const p = parseConfig(text);
  const t = (type && type in TYPE_LABEL ? type : guessType(text)) as keyof typeof TYPE_LABEL;
  const x = crosshairFromText(text);
  return {
    kind: "config", eyebrow: `${TYPE_LABEL[t]} config`, title: name, owner: creator, source: "Config text · never executed by CS2Police",
    stats: [
      { label: "Settings", value: String(p.cvars.size) },
      { label: "Binds", value: String(p.binds.size) },
      ...(p.aliases.size ? [{ label: "Aliases", value: String(p.aliases.size) }] : []),
    ],
    lines: x ? undefined : statements(text).slice(0, 5),
    crosshair: x ?? undefined,
  };
}

/* ───────────────────────────── Share links ───────────────────────────── */

export async function createShare(userId: string, kind: string, ref: string | null, opts: CardOptions) {
  if (!isCardKind(kind)) throw new HttpError(400, "Unknown card type.", "validation");
  const rl = await rateLimit(`cards:${userId}`, 30, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many share links. Try again later.", "rate_limited");
  const active = await db.shareCard.count({ where: { userId, revokedAt: null } });
  if (active >= ACTIVE_CARDS_MAX) throw new HttpError(409, `You can have up to ${ACTIVE_CARDS_MAX} active share links. Revoke one first.`, "card_limit");
  const data = await buildCard(userId, kind, ref, opts);
  const token = randomBytes(16).toString("hex");
  const row = await db.shareCard.create({ data: { token, userId, kind, ref, title: data.title, data: data as unknown as Prisma.InputJsonValue } });
  return { id: row.id, token, kind, title: row.title, createdAt: row.createdAt.toISOString() };
}

export async function listShares(userId: string) {
  const rows = await db.shareCard.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100 });
  return rows.map((r) => ({ id: r.id, token: r.revokedAt ? null : r.token, kind: r.kind as CardKind, kindLabel: KIND_LABEL[r.kind as CardKind] ?? r.kind, title: r.title, createdAt: r.createdAt.toISOString(), revokedAt: r.revokedAt?.toISOString() ?? null }));
}

/** Revoking is permanent for that token; another user's id is indistinguishable from a missing one. */
export async function revokeShare(userId: string, id: string) {
  const r = await db.shareCard.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (r.count === 0 && !(await db.shareCard.findFirst({ where: { id, userId }, select: { id: true } }))) throw notFound("Share link");
  return { ok: true as const };
}

/** Public lookup by token. Revoked or unknown tokens return null. */
export async function sharedCard(token: string): Promise<{ data: CardData; createdAt: string; userId: string; id: string } | null> {
  if (!TOKEN_RE.test(token)) return null;
  const r = await db.shareCard.findUnique({ where: { token } });
  if (!r || r.revokedAt) return null;
  return { data: sanitizeCard(r.data as unknown as CardData), createdAt: r.createdAt.toISOString(), userId: r.userId, id: r.id };
}

/** What the owner could make a card from (for the builder page). Ids and labels only, all their own. */
export async function cardSources(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { steamId: true } });
  const [recs, achievements, matches, configs, inv] = await Promise.all([
    loadRecords(userId),
    db.achievement.findMany({ where: { userId }, orderBy: { unlockedAt: "desc" } }),
    db.matchRecord.findMany({ where: { userId }, orderBy: { playedAt: "desc" }, take: 30, select: { id: true, map: true, roundsWon: true, roundsLost: true, playedAt: true } }),
    db.savedConfig.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, name: true, data: true } }),
    user ? db.inventorySnapshot.findUnique({ where: { steamId: user.steamId }, select: { fetchedAt: true } }) : null,
  ]);
  const textual = configs.filter((c) => isTextConfig(c.data));
  return {
    trainingRecords: personalBests(recs).map((p) => ({ ref: p.kind, label: `${TRAINING_LABEL[p.kind]}: ${formatScore(p.kind, p.best)}` })),
    trainingProgress: recs.length > 0,
    achievements: achievements.map((a) => ({ ref: a.key, label: ACHIEVEMENTS.find((x) => x.key === a.key)?.title ?? a.key })).filter((a) => ACHIEVEMENTS.some((x) => x.key === a.ref)),
    matches: matches.map((m) => ({ ref: m.id, label: `${MAP_LABEL[m.map as keyof typeof MAP_LABEL] ?? m.map} ${m.roundsWon}–${m.roundsLost} · ${fmtDay(m.playedAt)}` })),
    configs: textual.map((c) => ({ ref: c.id, label: c.name })),
    crosshairs: textual.filter((c) => crosshairFromText(configText(c.data)) !== null).map((c) => ({ ref: c.id, label: c.name })),
    inventory: !!inv,
  };
}

/** On account deletion every share link goes; on export they are listed without their tokens. */
export async function eraseShares(tx: Prisma.TransactionClient, userId: string) {
  return (await tx.shareCard.deleteMany({ where: { userId } })).count;
}
export async function exportShares(userId: string) {
  const rows = await db.shareCard.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => ({ kind: r.kind, title: r.title, card: r.data, createdAt: r.createdAt.toISOString(), revokedAt: r.revokedAt?.toISOString() ?? null }));
}
