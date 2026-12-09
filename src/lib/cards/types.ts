/**
 * Shareable visual cards: one generic card shape that every card kind is built into, so a new kind (for example
 * team tournament results, once tournament models exist) only needs a builder, never a new renderer.
 * Cards never carry accusations, other players' identities or private account data.
 */
import type { Crosshair } from "@/tools/config/crosshair.logic";

export const CARD_KINDS = ["training_record", "training_progress", "achievement", "match", "inventory", "crosshair", "config"] as const;
export type CardKind = (typeof CARD_KINDS)[number];
export const isCardKind = (s: unknown): s is CardKind => typeof s === "string" && (CARD_KINDS as readonly string[]).includes(s);

export const KIND_LABEL: Record<CardKind, string> = {
  training_record: "Training personal record", training_progress: "Training progress", achievement: "Achievement", match: "Match statistics",
  inventory: "Inventory summary", crosshair: "Crosshair", config: "Configuration",
};

export type CardStat = { label: string; value: string };

export type CardData = {
  kind: CardKind | "library_config";
  /** Small label above the title, e.g. "Training personal record". */
  eyebrow: string;
  title: string;
  /** Up to four headline figures. */
  stats: CardStat[];
  /** Up to five short text lines (e.g. a config excerpt). */
  lines?: string[];
  /** Up to eight bars for a small chart (e.g. sessions per week). */
  bars?: { label: string; value: number }[];
  crosshair?: Crosshair;
  /** Where the figures come from: "Manual entry", "Estimate", "Recorded on CS2Police" … always shown. */
  source: string;
  /** The owner's display name, only when they chose to show it. */
  owner?: string | null;
  /** The owner's SteamID64, only on inventory cards and only when they chose to show it. */
  steamId?: string | null;
  footnote?: string;
};

export type CardOptions = { showName?: boolean; showSteamId?: boolean };

/** Lowercase only: the proxy lowercases mixed-case public paths, which would break a case-sensitive token. */
export const TOKEN_RE = /^[a-f0-9]{32}$/;
export const ACTIVE_CARDS_MAX = 50;
export const CARD_SIZE = { width: 1200, height: 630 } as const;
/** Public cards (approved library configs, share-code crosshairs) are cacheable; token cards never are (revocation must be immediate). */
export const PUBLIC_IMAGE_CACHE = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400";
export const PRIVATE_IMAGE_CACHE = "private, no-store, max-age=0";

/** Clamp a card to what the renderer lays out, and strip anything that does not belong on a card. */
export function sanitizeCard(c: CardData): CardData {
  const t = (s: string, n: number) => String(s ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").slice(0, n);
  return {
    kind: c.kind, eyebrow: t(c.eyebrow, 60), title: t(c.title, 90),
    stats: c.stats.slice(0, 4).map((s) => ({ label: t(s.label, 28), value: t(s.value, 24) })),
    lines: c.lines?.slice(0, 5).map((l) => t(l, 70)),
    bars: c.bars?.slice(0, 8).map((b) => ({ label: t(b.label, 10), value: Math.max(0, Number(b.value) || 0) })),
    crosshair: c.crosshair, source: t(c.source, 80), owner: c.owner ? t(c.owner, 40) : null,
    steamId: c.kind === "inventory" && c.steamId && /^7656119\d{10}$/.test(c.steamId) ? c.steamId : null,
    footnote: c.footnote ? t(c.footnote, 120) : undefined,
  };
}
