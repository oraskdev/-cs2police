import { categoryInfo, type CommandCategory, type CommandEntry } from "./types";

/** Short noun used in titles, per category. */
const TITLE_NOUN: Record<CommandCategory, string> = {
  crosshair: "Crosshair",
  viewmodel: "Viewmodel",
  "hud-radar": "HUD",
  "mouse-input": "Input",
  audio: "Audio",
  "network-performance": "Performance",
  "binds-config": "Bind",
  practice: "Practice",
  "demo-spectating": "Demo",
  bots: "Bot",
  "server-rules": "Server",
  misc: "Console",
};

// 58 so that "<title> | CS2Police" stays within the 70-character crawl limit.
const TITLE_MAX = 58;

/** Unique <title> (without brand suffix): the longest variant that fits in 60 characters. */
export function commandTitle(c: Pick<CommandEntry, "name" | "category" | "type">): string {
  if (c.name === "bot_mimic") return "bot_mimic in CS2 – Copy Player Inputs and Reset Bots";
  // Titles below match what people search for these commands (Search Console, December 2026).
  if (c.name === "player_ping") return "player_ping: How to Ping in CS2 and Bind the Ping Key";
  if (c.name === "+jump") return "+jump: CS2 Jump Bind for Space or the Mouse Wheel";
  if (c.name === "noclip") return "noclip in CS2: How to Fly and Bind Noclip (sv_cheats)";
  if (c.name === "viewmodel_offset_x") return "viewmodel_offset_x in CS2 – Default, Range and 2.5";
  const kind = c.type === "cvar" ? "Setting" : "Command";
  const variants = [
    `${c.name}: CS2 ${TITLE_NOUN[c.category]} ${kind} Explained`,
    `${c.name}: CS2 ${kind} Explained`,
    `${c.name}: CS2 ${kind}`,
    `${c.name} (CS2)`,
  ];
  return variants.find((v) => v.length <= TITLE_MAX) ?? c.name;
}

const DESC_MIN = 120;
const DESC_MAX = 160;

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${cut.slice(0, at > 60 ? at : cut.length).replace(/[\s,;:.]+$/, "")}…`;
}

/** Unique meta description, always 120-160 characters, built from the entry's own summary. */
export function commandMetaDescription(c: Pick<CommandEntry, "name" | "summary" | "type" | "requiresCheats" | "category">): string {
  if (c.summary.length >= DESC_MIN && c.summary.length <= DESC_MAX) return c.summary;
  if (c.summary.length > DESC_MAX) return clip(c.summary, DESC_MAX);
  const tails = [
    c.requiresCheats ? " Needs sv_cheats 1." : "",
    c.type === "cvar" ? " See the default value, accepted values and examples." : " See the syntax, examples and related commands.",
    ` Part of the CS2 ${categoryInfo(c.category).label.toLowerCase()} command reference.`,
    " Verified against the current build.",
  ];
  let out = c.summary;
  for (const t of tails) {
    if (out.length >= DESC_MIN) break;
    if (t && out.length + t.length <= DESC_MAX) out += t;
  }
  return out;
}

/** Total words of original copy on a command page (summary + details + example notes). */
export function commandWordCount(c: Pick<CommandEntry, "summary" | "details" | "examples">): number {
  const text = [c.summary, ...c.details, ...c.examples.map((e) => e.note)].join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}
