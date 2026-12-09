/**
 * Which lineups get their own indexable page, and the URL, title and description of each. A lineup only gets a page
 * when its record is complete: three-node geometry (stand, aim angles, landing spot), a grenade type, a name, and at
 * least one written instruction from the author beyond a bare technique word or a setpos line. Everything else stays
 * available in the interactive finder but is not published as a standalone page.
 */
import { LINEUPS } from "./data";
import { GRENADE_LABEL, LINEUP_MAPS, LINEUP_MAP_NAME, LINEUP_SOURCE, type GrenadeType, type Lineup, type LineupMap } from "./types";

export const LINEUP_PAGES_UPDATED = LINEUP_SOURCE.snapshotDate;

const GRENADE_SHORT: Record<GrenadeType, string> = { smoke: "Smoke", flash: "Flash", molotov: "Molotov", he: "HE" };

const finite = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every((x) => typeof x === "number" && Number.isFinite(x));

/** Author text with technique words, setpos lines and punctuation removed; what is left must say something. */
export function substantiveNote(l: Pick<Lineup, "standNote" | "aimNote">): string {
  return `${l.standNote} ${l.aimNote}`
    .replace(/setpos\s+[-\d.\s]+/gi, " ")
    .replace(/\b(step|shift|walk|run(ning)?|middle[- ]click|middle|jump|throw|left|right|click|crouch|w)\b/gi, " ")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim();
}

export function isPageEligible(l: Lineup): boolean {
  return (
    (LINEUP_MAPS as readonly string[]).includes(l.map) &&
    !!GRENADE_LABEL[l.type] &&
    l.name.trim().length >= 3 &&
    finite(l.stand, 3) && finite(l.aim, 2) && finite(l.land, 3) &&
    substantiveNote(l).length >= 8
  );
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
}

/** URL slug: the name plus the stable 8-hex id suffix, so two lineups with the same name never collide. */
export function lineupSlug(l: Pick<Lineup, "id" | "name">): string {
  return `${slugify(l.name) || "lineup"}-${l.id.split("-").pop()}`;
}

export const PAGE_LINEUPS: Lineup[] = LINEUPS.filter(isPageEligible).sort((a, b) => a.map.localeCompare(b.map) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

/** Variant number among eligible lineups that share a map and (case-insensitive) name, or null when the name is unique. */
const variants = new Map<string, { n: number; of: number }>();
{
  const groups = new Map<string, Lineup[]>();
  for (const l of PAGE_LINEUPS) { const k = `${l.map}|${l.name.trim().toLowerCase()}`; groups.set(k, [...(groups.get(k) ?? []), l]); }
  for (const g of groups.values()) if (g.length > 1) g.forEach((l, i) => variants.set(l.id, { n: i + 1, of: g.length }));
}
export function lineupVariant(l: Pick<Lineup, "id">) {
  return variants.get(l.id) ?? null;
}

const bySlug = new Map(PAGE_LINEUPS.map((l) => [`${l.map}/${lineupSlug(l)}`, l]));
export function getPageLineup(map: string, slug: string): Lineup | undefined {
  return bySlug.get(`${map}/${slug}`);
}

export function pageLineupsFor(map: string): Lineup[] {
  return PAGE_LINEUPS.filter((l) => l.map === map);
}

export function lineupPath(l: Pick<Lineup, "id" | "name" | "map">): string {
  return `/lineups/${l.map}/${lineupSlug(l)}`;
}

/** Maps that have at least one lineup page. */
export const LINEUP_PAGE_MAPS: LineupMap[] = LINEUP_MAPS.filter((m) => PAGE_LINEUPS.some((l) => l.map === m));

function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), Math.floor(max * 0.6))).replace(/[\s,.;:–-]+$/, "")}…`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sentence = (s: string) => { const t = s.trim().replace(/\s+/g, " "); return t ? cap(/[.!?]$/.test(t) ? t : `${t}.`) : ""; };

export function lineupSeo(l: Lineup): { title: string; description: string; h1: string; path: string } {
  const map = LINEUP_MAP_NAME[l.map as LineupMap];
  const v = lineupVariant(l);
  const vText = v ? ` (${v.n} of ${v.of})` : "";
  const prefix = `${map} ${GRENADE_SHORT[l.type]} Lineup: `;
  // 58 leaves room for the " | CS2Police" title suffix within 70 characters.
  const title = prefix + clip(l.name.trim(), 58 - prefix.length - vText.length) + vText;
  const lead = clip(`${GRENADE_LABEL[l.type]} lineup on ${map}: ${l.name.trim()}${vText}${l.jump ? ", jump throw" : ""}.`, 100);
  const tail = " With stand spot, aim angle and landing.";
  const notes = sentence([l.standNote, l.aimNote].map((s) => s.replace(/setpos\s+[-\d.\s]+/gi, "").trim().replace(/[.\s]+$/, "")).filter(Boolean).join(". "));
  const room = 160 - lead.length - 1;
  const description = (notes.length + tail.length <= room ? `${lead} ${notes}${tail}` : `${lead} ${clip(notes, room)}`).replace(/\s+/g, " ").trim();
  return { title, description, h1: `${l.name.trim()}${vText}`, path: lineupPath(l) };
}

export function setposCommand(l: Pick<Lineup, "stand" | "aim">): string {
  const f = (n: number) => n.toFixed(2);
  // The recorded standing point is at floor level; 8 units of headroom stop the teleport from clipping into the floor.
  return `setpos ${f(l.stand[0])} ${f(l.stand[1])} ${f(l.stand[2] + 8)}; setang ${f(l.aim[0])} ${f(l.aim[1])} 0`;
}
