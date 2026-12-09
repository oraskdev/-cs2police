/**
 * Plain-text hygiene for community features (Team Finder, team workspace, tournaments).
 * Everything user-written is stored and rendered as text: React escapes it on output and nothing is ever
 * injected as HTML. These helpers only normalise, cap and (where asked) strip links.
 */

import { MAPS } from "@/content/maps";

/** Removes control characters (keeps newline and tab), normalises line endings, trims and caps length. */
export function cleanText(input: string, max: number): string {
  return input
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁤﻿]/g, "")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim()
    .slice(0, max);
}

/** One-line text: also collapses whitespace. */
export function cleanLine(input: string, max: number): string {
  return cleanText(input, max * 2).replace(/\s+/g, " ").trim().slice(0, max);
}

const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|gg|io|me|ru|cn|xyz|top|link|ly|co|info|biz|tk|shop|site|online|store|app|dev|tv|cc|pw|club|live)\b(?:\/[^\s<>"']*)?/gi;

/** Replaces anything that looks like a link or domain with "[link removed]" (contact requests and listing bios). */
export function stripLinks(input: string): { text: string; removed: number } {
  let removed = 0;
  // Trailing punctuation after a link belongs to the sentence, not the link.
  const text = input.replace(LINK, (m) => { removed++; return "[link removed]" + (/[.,;:!?)\]]+$/.exec(m)?.[0] ?? ""); });
  return { text, removed };
}

export const MAP_SLUGS = MAPS.map((m) => m.slug);
export const MAP_NAMES: Record<string, string> = Object.fromEntries(MAPS.map((m) => [m.slug, m.name]));

export const REGIONS = ["EU West", "EU East", "North America East", "North America West", "South America", "CIS", "Middle East", "Asia", "Oceania", "Africa"] as const;
export const LANGUAGES = ["English", "German", "French", "Spanish", "Portuguese", "Russian", "Polish", "Turkish", "Swedish", "Danish", "Finnish", "Norwegian", "Dutch", "Italian", "Czech", "Ukrainian", "Romanian", "Hungarian", "Arabic", "Chinese", "Japanese", "Korean"] as const;
export const ROLES = ["Entry fragger", "AWPer", "Support", "Lurker", "In-game leader", "Rifler", "Anchor", "Flex"] as const;
export const GOALS = ["competitive", "casual", "both"] as const;
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** True when `tz` is an IANA time zone this runtime knows. */
export function validTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
}

/**
 * Converts a wall-clock date and time in an IANA time zone to a UTC Date (e.g. "2026-12-20", "19:30", "Europe/Berlin").
 * Iterates twice so the offset is right on either side of a DST change.
 */
export function zonedToUtc(date: string, time: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m || !t || !validTimeZone(tz)) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]);
  if (Number.isNaN(wall)) return null;
  const offset = (at: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at;
  };
  let utc = wall - offset(wall);
  utc = wall - offset(utc);
  return new Date(utc);
}
