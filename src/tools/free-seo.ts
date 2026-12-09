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

/** The site template appends " | CS2Police" (12 chars); crawl limits are 70 for the full title and 70-170 for descriptions. */
export const TITLE_SUFFIX_LENGTH = " | CS2Police".length;
export const MAX_BASE_TITLE = 70 - TITLE_SUFFIX_LENGTH;
export const MAX_DESCRIPTION = 165;

/** Adds "Free" to a live tool's title only when the result still fits the title limit; never truncates mid-word. */
export function freeToolTitle(tool: ToolMeta): string {
  if (/\bfree\b/i.test(tool.title)) return tool.title;
  const candidates = ["Free " + tool.title, tool.title, "Free " + tool.name, tool.name];
  return candidates.find((c) => c.length <= MAX_BASE_TITLE) ?? tool.title;
}

/** Prefixes "Free online tool." when it fits; otherwise "Free:" or the plain description, so it never exceeds the limit. */
export function freeToolDescription(tool: ToolMeta): string {
  if (/\bfree\b/i.test(tool.description)) return tool.description;
  const candidates = ["Free online tool. " + tool.description, "Free: " + tool.description, tool.description];
  return candidates.find((c) => c.length <= MAX_DESCRIPTION) ?? tool.description;
}
