import type { DepartmentSlug, ToolCategory, ToolMeta } from "../types";
import catalog from "./catalog.json";
import { calculate } from "./logic";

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
  const sample = calculate(tool.slug, tool.fields, tool.fields.map((f) => String(f.initial)));
  const peers = [...catalog.slice(index + 1), ...catalog.slice(0, index)].filter((r) => r.department === department);
  const reward = tool.slug.includes("reward") || tool.slug === "passive-income-with-cs2police";
  const sources = reward ? [{ label: "CS2Police skin reward terms and enrollment", url: "/supporter#skin-credit" }] :
    tool.result.toLowerCase().includes("command") ? [{ label: "CS2 console variable reference", url: "/commands" }] : [];
  return {
    slug: tool.slug, name: tool.name, title: tool.name, h1: tool.name,
    description: tool.description, summary: tool.description, blurb: tool.description, department, category: categories[department],
    howTo: ["Change the example values to use your own measurements.", tool.method],
    sections: [], examples: [{ title: tool.result, body: tool.fields.map((f) => f.label + " = " + f.initial).join(", ") +
      ". " + tool.result + " = " + (typeof sample === "number" ? Number(sample.toFixed(6)) : sample) + "." }],
    keywords: [tool.name, tool.result], faq: [], sources, dataDeps: ["Your inputs. Calculated locally in your browser."],
    updated: "2026-12-11", related: [anchors[department], ...peers.slice(0, 4).map((r) => r.slug)], status: "live", tests: ["tests/unit/core/workshop.test.ts"],
  };
});
