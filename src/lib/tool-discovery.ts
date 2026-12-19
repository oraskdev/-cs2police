import { createHash } from "node:crypto";
import { db } from "./db";
import { getSetting } from "./settings";
import { visibleTools } from "./visible-tools";
import { toolPath } from "@/tools/path";
import type { ToolMeta } from "@/tools/types";
import { DEPARTMENTS, departmentPath } from "@/tools/departments";
import sourceHashes from "@/generated/tool-revisions.json";
import seoOverrides from "@/generated/seo-overrides.json";
import workshop from "@/tools/workshop/catalog.json";

export const DISCOVERY_KEY = "seo.tools.indexnow.v1";
export type ToolSnapshot = Record<string, { digest: string; lastmod: string }>;
const revisions: Record<string, string> = sourceHashes;
const reviewedSeo: Record<string, unknown> = seoOverrides;
const definitions = new Map(workshop.map((item) => [item.slug, item]));

// The registry's review date can predate changes to a tool's UI or canonical page.
const changes: Record<string, string> = {
  "/report-now": "2026-12-09",
  "/cs2-crosshair-generator": "2026-12-10",
  "/cs2-console-commands": "2026-12-10",
  "/cs2-inventory-value": "2026-12-11",
  "/cs2-inventory-lookup": "2026-12-11",
};
for (const slug of ["cs2-map-rank-checker", "cs2-premier-rating-checker", "cs2-wingman-rank-checker", "cs2-win-rate-checker", "cs2-aim-stats-checker", "cs2-player-rank-compare"]) {
  changes["/" + slug] = "2026-12-19";
}
for (const slug of ["steam-profile-checker", "vac-ban-checker", "steam-game-ban-checker", "steamid-finder", "steam-vanity-url-resolver"]) {
  changes["/" + slug] = "2026-12-10";
}
for (const slug of ["steamid-converter", "edpi-calculator", "cs2-sensitivity-converter", "cs2-demo-metadata-parser",
  "reaction-time-test", "cs2-aim-trainer", "cs2-callout-trainer", "valorant-to-cs2-sensitivity", "fortnite-to-cs2-sensitivity",
  "pubg-to-cs2-sensitivity", "overwatch-to-cs2-sensitivity", "apex-to-cs2-sensitivity"]) {
  changes["/" + slug] = "2026-12-09";
}

/** Stable between deployments. Record real changes even when a source review date is unchanged. */
export function toolSnapshot(tools: ToolMeta[], prior: ToolSnapshot, notices: Record<string, { notice?: string }>, today: string) {
  const snapshot: ToolSnapshot = {};
  const first = Object.keys(prior).length === 0;
  function add(path: string, date: string, value: unknown) {
    const digest = createHash("sha256").update(JSON.stringify([value, reviewedSeo[path]])).digest("hex");
    const old = prior[path];
    const lastmod = old?.digest === digest ? old.lastmod : first ? date : today;
    snapshot[path] = { digest, lastmod };
  }
  for (const t of tools) {
    const path = toolPath(t.slug);
    const date = changes[path] > t.updated ? changes[path] : t.updated;
    add(path, date, [t, revisions[t.slug], definitions.get(t.slug), notices[t.slug]?.notice]);
  }
  const cards = tools.map(({ slug, name, blurb, department }) => ({ slug, name, blurb, department }));
  add("/", "2026-12-12", tools.length);
  add("/tools", "2026-12-12", [DEPARTMENTS, cards]);
  for (const d of DEPARTMENTS) {
    const members = cards.filter((card) => card.department === d.slug);
    const latest = members.map((card) => snapshot[toolPath(card.slug)].lastmod).sort().at(-1);
    add(departmentPath(d.slug), d.slug === "player-steam" ? "2026-12-12" : latest && latest > "2026-12-09" ? latest : "2026-12-09", [d, members]);
  }
  const changed = Object.keys(snapshot).filter((path) => snapshot[path].digest !== prior[path]?.digest);
  return { snapshot, changed };
}

export async function toolDiscovery() {
  const [tools, prior, overrides] = await Promise.all([
    visibleTools(), db.setting.findUnique({ where: { key: DISCOVERY_KEY } }), getSetting("tools.overrides"),
  ]);
  return toolSnapshot(tools, (prior?.value ?? {}) as ToolSnapshot, overrides, new Date().toISOString().slice(0, 10));
}
