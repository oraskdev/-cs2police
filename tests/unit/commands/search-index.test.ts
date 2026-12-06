import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { CATEGORY_COUNTS, COMMANDS, toSearchItem } from "@/content/commands";
import { COMMAND_INDEX, COMMAND_INDEX_CATEGORIES } from "@/tools/data/command-index.generated";
import { dataTools } from "@/tools/groups/data.meta";

const FILE = path.resolve(__dirname, "../../../src/tools/data/command-index.generated.ts");

function render(): string {
  const items = COMMANDS.map(toSearchItem);
  const cats = CATEGORY_COUNTS.map((c) => ({ id: c.id, label: c.label }));
  return [
    "// GENERATED from src/content/commands. Do not edit by hand.",
    "// Regenerate with: UPDATE_COMMAND_INDEX=1 npx vitest run tests/unit/commands/search-index.test.ts",
    'import type { CommandSearchItem } from "@/content/commands/search";',
    'import type { CategoryOption } from "./commandSearch.logic";',
    "",
    `export const COMMAND_INDEX: CommandSearchItem[] = ${JSON.stringify(items, null, 1)};`,
    "",
    `export const COMMAND_INDEX_CATEGORIES: CategoryOption[] = ${JSON.stringify(cats, null, 1)};`,
    "",
  ].join("\n");
}

describe("generated browser search index", () => {
  if (process.env.UPDATE_COMMAND_INDEX === "1") {
    it("regenerates the file", () => {
      writeFileSync(FILE, render());
    });
    return;
  }

  it("is in sync with the command dataset (run with UPDATE_COMMAND_INDEX=1 to regenerate)", () => {
    expect(COMMAND_INDEX).toEqual(COMMANDS.map(toSearchItem));
    expect(COMMAND_INDEX_CATEGORIES).toEqual(CATEGORY_COUNTS.map((c) => ({ id: c.id, label: c.label })));
  });

  it("carries only the slim fields needed by the search UI", () => {
    const allowed = new Set(["name", "slug", "category", "type", "summary", "defaultValue", "requiresCheats"]);
    for (const item of COMMAND_INDEX) for (const key of Object.keys(item)) expect(allowed.has(key), `${item.name}.${key}`).toBe(true);
  });
});

describe("cs2-console-commands tool meta", () => {
  const tool = dataTools.find((t) => t.slug === "cs2-console-commands");

  it("exists, is live and meets the registry quality bar", () => {
    expect(tool).toBeDefined();
    if (!tool) return;
    expect(tool.name).toBe("CS2 Console Command Search");
    expect(tool.category).toBe("config");
    expect(tool.status).toBe("live");
    expect(tool.title.length).toBeGreaterThanOrEqual(40);
    expect(tool.title.length).toBeLessThanOrEqual(60);
    expect(tool.description.length).toBeGreaterThanOrEqual(120);
    expect(tool.description.length).toBeLessThanOrEqual(160);
    expect(tool.blurb.length).toBeLessThanOrEqual(90);
    expect(tool.howTo.length).toBeGreaterThanOrEqual(3);
    expect(tool.howTo.length).toBeLessThanOrEqual(5);
    expect(tool.sections.length).toBeGreaterThanOrEqual(2);
    const words = tool.sections.flatMap((s) => s.body).join(" ").split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(250);
    expect(tool.faq.length).toBeGreaterThanOrEqual(3);
    expect(tool.faq.length).toBeLessThanOrEqual(5);
    expect(tool.sources.length).toBeGreaterThanOrEqual(1);
    expect(tool.related.length).toBeGreaterThanOrEqual(3);
    expect(tool.related.length).toBeLessThanOrEqual(5);
    expect(tool.updated).toBe("2026-12-06");
    expect(tool.description).toContain(String(COMMANDS.length));
  });

  it("uses plain strings without markdown or HTML", () => {
    if (!tool) return;
    const text = [tool.title, tool.description, tool.h1, tool.summary, ...tool.howTo, ...tool.sections.flatMap((s) => [s.heading, ...s.body]), ...(tool.examples ?? []).flatMap((e) => [e.title, e.body]), ...tool.faq.flatMap((f) => [f.q, f.a])].join("\n");
    expect(text).not.toMatch(/<[a-z/][^>]*>/i);
    expect(text).not.toMatch(/\*\*|\]\(|`/);
  });
});
