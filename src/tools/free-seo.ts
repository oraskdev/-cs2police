import type { ToolMeta } from "./types";

/** Free intent for real tools, not hidden tags, doorway pages or paid options. */
export function withFreeKeywords(tool: ToolMeta): ToolMeta {
  if (tool.status !== "live" && !tool.module) return tool;
  const name = tool.name.toLowerCase();
  const phrase = /\bcs2\b|steam|faceit|counter-strike/i.test(name) ? name : "cs2 " + name;
  const variants = ["free " + phrase, phrase + " free", "free online " + phrase, phrase + " online free",
    "free counter-strike 2 " + phrase.replace(/^cs2 /, ""), "free " + name + " online"];
  return { ...tool, keywords: [...new Set([...tool.keywords, ...variants])] };
}

export function freeToolTitle(tool: ToolMeta): string {
  if (/\bfree\b/i.test(tool.title)) return tool.title;
  const full = "Free " + tool.title;
  return full.length <= 66 ? full : "Free " + tool.name;
}

export function freeToolDescription(tool: ToolMeta): string {
  if (/\bfree\b/i.test(tool.description)) return tool.description;
  return "Free online tool. " + tool.description;
}
