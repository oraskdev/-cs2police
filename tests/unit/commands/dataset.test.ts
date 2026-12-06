import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  CATEGORY_COUNTS,
  CHEATS_LABEL,
  COMMANDS,
  COMMANDS_UPDATED,
  NOTE_DATES,
  commandMetaDescription,
  commandSlug,
  commandTitle,
  commandWordCount,
  commandsByCategory,
  getCommand,
  relatedCommands,
  sourceLabel,
} from "@/content/commands";

const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));

describe("command dataset integrity", () => {
  it("ships a non-trivial dataset", () => {
    expect(COMMANDS.length).toBeGreaterThanOrEqual(100);
  });

  it("has unique names", () => {
    const names = COMMANDS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("has unique slugs", () => {
    const slugs = COMMANDS.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("uses lowercase URL-safe slugs derived from the name", () => {
    for (const c of COMMANDS) {
      expect(c.slug, c.name).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(c.slug.length, c.name).toBeLessThanOrEqual(64);
      expect(c.slug, c.name).toBe(commandSlug(c.name));
    }
  });

  it("uses plausible console names", () => {
    for (const c of COMMANDS) expect(c.name, c.name).toMatch(/^[+]?[a-z][a-z0-9_]*$/);
  });

  it("only links to related commands that exist, never to itself, without duplicates", () => {
    for (const c of COMMANDS) {
      expect(c.related.length, c.name).toBeGreaterThanOrEqual(3);
      expect(new Set(c.related).size, c.name).toBe(c.related.length);
      for (const slug of c.related) {
        expect(slug, `${c.name} -> itself`).not.toBe(c.slug);
        expect(getCommand(slug), `${c.name} -> ${slug}`).toBeDefined();
      }
      expect(relatedCommands(c).length, c.name).toBe(c.related.length);
    }
  });

  it("cites at least one https source per entry, with no duplicates", () => {
    for (const c of COMMANDS) {
      expect(c.sources.length, c.name).toBeGreaterThanOrEqual(1);
      expect(new Set(c.sources).size, c.name).toBe(c.sources.length);
      for (const url of c.sources) {
        expect(url, c.name).toMatch(/^https:\/\/(github\.com\/SteamDatabase\/GameTracking-CS2\/|store\.steampowered\.com\/news\/app\/730\/view\/\d+$)/);
        expect(sourceLabel(url).length, url).toBeGreaterThan(10);
      }
    }
  });

  it("knows the date of every cited release note", () => {
    for (const c of COMMANDS) {
      for (const url of c.sources) {
        const m = /\/view\/(\d+)$/.exec(url);
        if (m) expect(NOTE_DATES[m[1]], `${c.name}: ${url}`).toMatch(/^20\d\d-\d\d-\d\d$/);
      }
    }
  });

  it("has unique, single-sentence-style summaries that start with the command name", () => {
    const summaries = COMMANDS.map((c) => c.summary);
    expect(new Set(summaries).size).toBe(summaries.length);
    for (const c of COMMANDS) {
      expect(c.summary.startsWith(c.name), c.name).toBe(true);
      expect(c.summary.endsWith("."), c.name).toBe(true);
      expect(c.summary.length, c.name).toBeGreaterThanOrEqual(35);
      expect(c.summary.length, c.name).toBeLessThanOrEqual(260);
    }
  });

  it("has 2-4 detail paragraphs with enough original content", () => {
    for (const c of COMMANDS) {
      expect(c.details.length, c.name).toBeGreaterThanOrEqual(2);
      expect(c.details.length, c.name).toBeLessThanOrEqual(4);
      for (const p of c.details) expect(p.length, c.name).toBeGreaterThanOrEqual(80);
      expect(c.details.join(" ").length, c.name).toBeGreaterThanOrEqual(600);
      // Summary + details + example notes. The page template adds a further ~70 words of
      // entry-specific usage guidance, keeping every page above ~180 words of original copy.
      expect(commandWordCount(c), c.name).toBeGreaterThanOrEqual(130);
    }
  });

  it("does not repeat a detail paragraph across entries", () => {
    const seen = new Map<string, string>();
    for (const c of COMMANDS) {
      for (const p of c.details) {
        expect(seen.get(p), `${c.name} duplicates a paragraph from ${seen.get(p)}`).toBeUndefined();
        seen.set(p, c.name);
      }
    }
  });

  it("has 1-3 examples, each with a console line and an explanation", () => {
    for (const c of COMMANDS) {
      expect(c.examples.length, c.name).toBeGreaterThanOrEqual(1);
      expect(c.examples.length, c.name).toBeLessThanOrEqual(3);
      const codes = c.examples.map((e) => e.code);
      expect(new Set(codes).size, c.name).toBe(codes.length);
      for (const e of c.examples) {
        expect(e.code.trim().length, c.name).toBeGreaterThan(0);
        expect(e.code, c.name).not.toMatch(/\n/);
        expect(e.note.length, c.name).toBeGreaterThanOrEqual(10);
      }
      // At least one example must actually use the command.
      expect(c.examples.some((e) => e.code.includes(c.name)), c.name).toBe(true);
    }
  });

  it("uses a known category, type, scope and the review date", () => {
    for (const c of COMMANDS) {
      expect(CATEGORY_IDS.has(c.category), c.name).toBe(true);
      expect(["cvar", "command"], c.name).toContain(c.type);
      expect(["client", "server"], c.name).toContain(c.scope);
      expect(typeof c.requiresCheats, c.name).toBe("boolean");
      expect(c.updated, c.name).toBe(COMMANDS_UPDATED);
      expect(c.syntax, c.name).toContain(c.name);
    }
    expect(COMMANDS_UPDATED).toBe("2026-12-06");
  });

  it("only gives defaults to settings, and never an empty default or range", () => {
    for (const c of COMMANDS) {
      if (c.type === "command") expect(c.defaultValue, c.name).toBeUndefined();
      if (c.defaultValue !== undefined) expect(c.defaultValue.trim().length, c.name).toBeGreaterThan(0);
      if (c.valueRange !== undefined) expect(c.valueRange.trim().length, c.name).toBeGreaterThan(0);
    }
  });

  it("tells the reader about sv_cheats on every cheat-protected entry", () => {
    expect(CHEATS_LABEL).toBe("Requires sv_cheats 1 (private/practice servers only)");
    const cheats = COMMANDS.filter((c) => c.requiresCheats);
    expect(cheats.length).toBeGreaterThan(0);
    for (const c of cheats) {
      const text = [c.summary, ...c.details].join(" ");
      expect(text, c.name).toMatch(/sv_cheats/);
    }
  });

  it("does not include commands that are absent or developer-only in the verified build", () => {
    const removed = ["net_graph", "cl_righthand", "cl_updaterate", "cl_cmdrate", "cq_netgraph", "cl_crosshairgap", "cl_crosshair_outlinethickness", "r_drawothermodels", "bindtoggle"];
    for (const name of removed) expect(COMMANDS.some((c) => c.name === name), name).toBe(false);
  });

  it("groups every command into a displayed category", () => {
    const total = CATEGORY_COUNTS.reduce((n, c) => n + c.count, 0);
    expect(total).toBe(COMMANDS.length);
    for (const c of CATEGORY_COUNTS) {
      expect(commandsByCategory(c.id).length).toBe(c.count);
      expect(c.label.length).toBeGreaterThan(2);
      expect(c.blurb.length).toBeGreaterThan(20);
    }
  });

  it("getCommand resolves slugs and rejects unknown ones", () => {
    expect(getCommand("cl-crosshairstyle")?.name).toBe("cl_crosshairstyle");
    expect(getCommand("plus-jump")?.name).toBe("+jump");
    expect(getCommand("cl_crosshairstyle")).toBeUndefined();
    expect(getCommand("")).toBeUndefined();
  });
});

describe("command page SEO helpers", () => {
  it("builds unique titles of at most 60 characters containing the command name", () => {
    const titles = COMMANDS.map((c) => commandTitle(c));
    expect(new Set(titles).size).toBe(titles.length);
    for (const c of COMMANDS) {
      const t = commandTitle(c);
      expect(t.length, t).toBeLessThanOrEqual(60);
      expect(t.startsWith(c.name), t).toBe(true);
      expect(t, t).toMatch(/CS2/);
    }
    expect(commandTitle(getCommand("cl-crosshairstyle")!)).toBe("cl_crosshairstyle: CS2 Crosshair Setting Explained");
  });

  it("builds unique meta descriptions between 120 and 160 characters", () => {
    const descriptions = COMMANDS.map((c) => commandMetaDescription(c));
    expect(new Set(descriptions).size).toBe(descriptions.length);
    for (const c of COMMANDS) {
      const d = commandMetaDescription(c);
      expect(d.length, `${c.name}: ${d.length}`).toBeGreaterThanOrEqual(120);
      expect(d.length, `${c.name}: ${d.length}`).toBeLessThanOrEqual(160);
      expect(d.startsWith(c.name), c.name).toBe(true);
    }
  });

  it("slugifies hold actions and underscores", () => {
    expect(commandSlug("+jump")).toBe("plus-jump");
    expect(commandSlug("cl_crosshair_gap")).toBe("cl-crosshair-gap");
    expect(commandSlug("Sensitivity")).toBe("sensitivity");
  });
});
