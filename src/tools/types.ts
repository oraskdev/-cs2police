import type { ComponentType } from "react";

export type ToolCategory = "steam" | "config" | "gameplay" | "economy";

export const CATEGORY_LABEL: Record<ToolCategory, string> = {
  steam: "Steam & reporting",
  config: "Settings & config",
  gameplay: "Gameplay & practice",
  economy: "Skins & economy",
};

/**
 * Departments group tools by what a player is trying to improve. Every tool belongs to exactly one.
 * Long-form landing content lives in ./departments.ts; this file only holds the lightweight, client-safe bits.
 */
export const DEPARTMENT_SLUGS = ["player-steam", "aim-academy", "skin-intelligence", "performance-lab", "config-studio", "map-academy", "hardware-lab", "pro-zone"] as const;
export type DepartmentSlug = (typeof DEPARTMENT_SLUGS)[number];

export const DEPARTMENT_LABEL: Record<DepartmentSlug, string> = {
  "player-steam": "Player & Steam Tools",
  "aim-academy": "Aim Academy",
  "skin-intelligence": "Skin Intelligence",
  "performance-lab": "Performance Lab",
  "config-studio": "Config Studio",
  "map-academy": "Map Academy",
  "hardware-lab": "Hardware Lab",
  "pro-zone": "Pro Zone",
};

/** Accent colour per department. All pass 4.5:1 against the navy page and panel backgrounds. */
export const DEPARTMENT_COLOR: Record<DepartmentSlug, string> = {
  "player-steam": "#6ba6ff",
  "aim-academy": "#ff8a8a",
  "skin-intelligence": "#f5c451",
  "performance-lab": "#4ade80",
  "config-studio": "#b794ff",
  "map-academy": "#2dd4bf",
  "hardware-lab": "#ffa45c",
  "pro-zone": "#dce6f5",
};

export type ToolMeta = {
  /** Canonical path is /{slug}. Lowercase, hyphenated, unique. */
  slug: string;
  /** Short name for cards and navigation, e.g. "eDPI Calculator". */
  name: string;
  /** <title>, unique, ideally 45–60 chars, without the brand suffix. */
  title: string;
  /** Meta description, unique, 120–160 chars. */
  description: string;
  /** Page H1, unique. */
  h1: string;
  category: ToolCategory;
  /** Department (directory section + landing page at /tools/{department}). */
  department: DepartmentSlug;
  /** One-line card blurb (≤ 90 chars). */
  blurb: string;
  /** Target keyword cluster (documentation + keyword map; not rendered as tags). */
  keywords: string[];
  /** Answer-first summary paragraph shown directly under the H1. */
  summary: string;
  /** Numbered steps. */
  howTo: string[];
  /** Original explanation sections (methodology, formulas, caveats). */
  sections: { heading: string; body: string[] }[];
  examples?: { title: string; body: string }[];
  faq: { q: string; a: string }[];
  /** Primary sources / provenance for formulas and data. */
  sources: { label: string; url: string }[];
  /** e.g. "None — runs entirely in your browser", "Steam Web API (ISteamUser)". */
  dataDeps: string[];
  /** ISO date the tool or its data was last reviewed. */
  updated: string;
  /** Slugs of related tools. */
  related: string[];
  /**
   * live: fully working. unavailable: depends on data/credentials we do not have;
   * the page renders an honest unavailable state, is noindexed, excluded from sitemaps and not counted.
   */
  status: "live" | "unavailable";
  unavailableReason?: string;
  /** Path(s) of the test file(s) covering this tool's logic. */
  tests: string[];
  /**
   * Optional integration module this tool belongs to. Module tools are declared `unavailable` in the static registry
   * and only exist (page, directory, sitemap) while the module is enabled; otherwise their URL is a plain 404.
   */
  module?: "faceit";
  /** True for tools whose output must carry the "heuristic / uncertain" label. */
  heuristic?: boolean;
};

export type ToolComponent = ComponentType<Record<string, never>>;
