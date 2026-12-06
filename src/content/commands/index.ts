import { crosshairCommands } from "./crosshair";
import { viewmodelCommands } from "./viewmodel";
import { hudRadarCommands } from "./hud-radar";
import { mouseInputCommands } from "./mouse-input";
import { audioCommands } from "./audio";
import { networkPerformanceCommands } from "./network-performance";
import { bindsConfigCommands } from "./binds-config";
import { practiceCommands } from "./practice";
import { botCommands } from "./bots";
import { demoSpectatingCommands } from "./demo-spectating";
import { serverRulesCommands } from "./server-rules";
import { miscCommands } from "./misc";
import { CATEGORIES, type CommandCategory, type CommandEntry } from "./types";

export * from "./types";
export * from "./search";
export * from "./seo";

/** Every command in the reference, in category order. */
export const COMMANDS: CommandEntry[] = [
  ...crosshairCommands,
  ...viewmodelCommands,
  ...hudRadarCommands,
  ...mouseInputCommands,
  ...audioCommands,
  ...networkPerformanceCommands,
  ...bindsConfigCommands,
  ...practiceCommands,
  ...demoSpectatingCommands,
  ...botCommands,
  ...serverRulesCommands,
  ...miscCommands,
];

const BY_SLUG = new Map(COMMANDS.map((c) => [c.slug, c]));

export function getCommand(slug: string): CommandEntry | undefined {
  return BY_SLUG.get(slug);
}

export function commandsByCategory(category: CommandCategory): CommandEntry[] {
  return COMMANDS.filter((c) => c.category === category);
}

/** Related entries that actually exist, in the order the entry lists them. */
export function relatedCommands(entry: CommandEntry): CommandEntry[] {
  const out: CommandEntry[] = [];
  for (const slug of entry.related) {
    const r = BY_SLUG.get(slug);
    if (r && r.slug !== entry.slug && !out.includes(r)) out.push(r);
  }
  return out;
}

/** Categories that have at least one command, in display order, with counts. */
export const CATEGORY_COUNTS = CATEGORIES.map((c) => ({ ...c, count: COMMANDS.filter((x) => x.category === c.id).length })).filter((c) => c.count > 0);
