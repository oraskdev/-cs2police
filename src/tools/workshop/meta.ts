import type { DepartmentSlug, ToolCategory, ToolMeta } from "../types";
import catalog from "./catalog.json";
import { workedExamples } from "./examples";

const categories: Record<DepartmentSlug, ToolCategory> = {
  "skin-intelligence": "economy", "config-studio": "config", "hardware-lab": "config", "performance-lab": "config",
  "player-steam": "steam", "aim-academy": "gameplay", "pro-zone": "gameplay", "map-academy": "gameplay",
};
const anchors: Record<DepartmentSlug, string> = {
  "skin-intelligence": "cs2-inventory-value", "config-studio": "cs2-console-commands", "hardware-lab": "cs2-resolution-calculator",
  "performance-lab": "cs2-frame-time-calculator", "player-steam": "steam-profile-checker", "aim-academy": "cs2-sensitivity-converter",
  "pro-zone": "cs2-match-statistics-dashboard", "map-academy": "cs2-map-callouts",
};

export const workshopTools: ToolMeta[] = catalog.map((tool, index) => {
  const department = tool.department as DepartmentSlug;
  const peers = [...catalog.slice(index + 1), ...catalog.slice(0, index)].filter((r) => r.department === department);
  const reward = tool.slug.includes("reward") || tool.slug === "passive-income-with-cs2police";
  const sources = reward ? [{ label: "CS2Police skin reward terms and enrollment", url: "/supporter#skin-credit" }] :
    tool.result.toLowerCase().includes("command") ? [{ label: "CS2 console variable reference", url: "/commands" }] : [];
  return {
    slug: tool.slug, name: tool.name, title: tool.name, h1: tool.name,
    description: tool.description, summary: tool.description, blurb: tool.description, department, category: categories[department],
    ...workedExamples(tool),
    keywords: [tool.name, tool.result], faq: [], sources, dataDeps: ["Your inputs. Calculated locally in your browser."],
    updated: "2026-12-15", related: [anchors[department], ...peers.slice(0, 4).map((r) => r.slug)], status: "live", tests: ["tests/unit/core/workshop.test.ts"],
  };
});
