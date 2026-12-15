import { contextLinks } from "./context-links";
import { viewer } from "./groups/viewer.meta";
import { workshopTools } from "./workshop/meta";
import type { ToolMeta, ToolCategory } from "./types";
import { withFreeKeywords } from "./free-seo";
import { steamTools } from "./groups/steam.meta";
import { sensTools } from "./groups/sens.meta";
import { configTools } from "./groups/config.meta";
import { gameplayTools } from "./groups/gameplay.meta";
import { practiceTools } from "./groups/practice.meta";
import { dataTools } from "./groups/data.meta";
import { faceitTools } from "./groups/faceit.meta";
import { expansionTools } from "./expansion/meta";
import { researchTools } from "./groups/research.meta";
import { trainingTools } from "./groups/training.meta";

/** Single source of truth for every tool page. Group files own their own metadata. */
export const ALL_TOOLS: ToolMeta[] = [...steamTools, ...sensTools, ...configTools, ...gameplayTools, ...practiceTools, ...dataTools, ...faceitTools, ...expansionTools, ...researchTools, viewer, ...trainingTools, ...workshopTools].map(withFreeKeywords).map((tool) => {
  const links = contextLinks[tool.slug];
  return links ? { ...tool, related: [...new Set([...tool.related, ...links])] } : tool;
});

const bySlug = new Map(ALL_TOOLS.map((t) => [t.slug, t]));
if (bySlug.size !== ALL_TOOLS.length) {
  const seen = new Set<string>();
  for (const t of ALL_TOOLS) { if (seen.has(t.slug)) throw new Error(`Duplicate tool slug: ${t.slug}`); seen.add(t.slug); }
}

export function getTool(slug: string): ToolMeta | undefined {
  return bySlug.get(slug);
}

/** Live tools only: this is the number we report. Unavailable tools are never counted. */
export const LIVE_TOOLS = ALL_TOOLS.filter((t) => t.status === "live");
/** Declared-but-unavailable tools that are not part of an optional module (shown honestly as unavailable, noindex). */
export const UNAVAILABLE_TOOLS = ALL_TOOLS.filter((t) => t.status !== "live" && !t.module);
/** Tools that exist only while their integration module is enabled. */
export const MODULE_TOOLS = ALL_TOOLS.filter((t) => !!t.module);

export function toolsByCategory(cat: ToolCategory): ToolMeta[] {
  return LIVE_TOOLS.filter((t) => t.category === cat);
}

export function relatedTools(t: ToolMeta, n = 6): ToolMeta[] {
  const out: ToolMeta[] = [];
  for (const s of t.related) { const r = bySlug.get(s); if (r && r.status === "live" && r.slug !== t.slug) out.push(r); }
  for (const r of LIVE_TOOLS) { if (out.length >= n) break; if (r.category === t.category && r.slug !== t.slug && !out.includes(r)) out.push(r); }
  return out.slice(0, n);
}
