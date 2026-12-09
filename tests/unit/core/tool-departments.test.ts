import { describe, expect, it } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { ALL_TOOLS, LIVE_TOOLS } from "@/tools/registry";
import { DEPARTMENT_COLOR, DEPARTMENT_LABEL, DEPARTMENT_SLUGS } from "@/tools/types";
import { DEPARTMENTS, getDepartment, departmentPath } from "@/tools/departments";
import { DEPARTMENT_GLYPHS, TOOL_GLYPHS } from "@/components/icons/glyphs";

const SHAPE = /^[~*-]?(p:M[\d\s.,MmLlHhVvCcSsQqTtAaZz-]+|c:[\d.\s-]+|e:[\d.\s-]+|r:[\d.\s-]+( rotate)?)$/;
const isGlyph = (g: readonly string[]) => g.length > 0 && g.every((s) => SHAPE.test(s));

describe("tool icons", () => {
  it("every live tool has its own dedicated icon (not the department fallback)", () => {
    const missing = LIVE_TOOLS.filter((t) => !Object.prototype.hasOwnProperty.call(TOOL_GLYPHS, t.slug)).map((t) => t.slug);
    expect(missing, `tools without an icon: ${missing.join(", ")}`).toEqual([]);
  });

  it("unavailable and module tools have icons too", () => {
    for (const t of ALL_TOOLS) expect(TOOL_GLYPHS[t.slug], t.slug).toBeDefined();
  });

  it("icons are well-formed and no icon is registered for a tool that does not exist", () => {
    const slugs = new Set(ALL_TOOLS.map((t) => t.slug));
    for (const [slug, g] of Object.entries(TOOL_GLYPHS)) {
      expect(slugs.has(slug), `orphan icon ${slug}`).toBe(true);
      expect(isGlyph(g), `malformed icon ${slug}: ${g.find((s) => !SHAPE.test(s))}`).toBe(true);
    }
  });

  it("tool icons are distinct drawings", () => {
    const seen = new Map<string, string>();
    for (const [slug, g] of Object.entries(TOOL_GLYPHS)) {
      const key = g.join("|");
      expect(seen.get(key), `${slug} duplicates ${seen.get(key)}`).toBeUndefined();
      seen.set(key, slug);
    }
  });

  it("every department has a fallback icon", () => {
    for (const d of DEPARTMENT_SLUGS) expect(isGlyph(DEPARTMENT_GLYPHS[d]), d).toBe(true);
  });
});

describe("tool departments", () => {
  it("every tool belongs to a valid department", () => {
    for (const t of ALL_TOOLS) expect(DEPARTMENT_SLUGS, t.slug).toContain(t.department);
  });

  it("department slugs are unique and do not collide with tool slugs or existing routes", () => {
    const slugs = DEPARTMENTS.map((d) => d.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const toolSlugs = new Set(ALL_TOOLS.map((t) => t.slug));
    for (const s of slugs) expect(toolSlugs.has(s), `${s} collides with a tool slug`).toBe(false);
    // /tools/{department} must not shadow a static route under /tools.
    const toolsDir = path.resolve(__dirname, "../../../src/app/(site)/tools");
    const staticChildren = readdirSync(toolsDir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith("[")).map((e) => e.name);
    for (const s of slugs) expect(staticChildren, `${s} collides with a static /tools route`).not.toContain(s);
    // And top-level site routes must not share a name (avoids confusing /aim-academy vs /tools/aim-academy).
    const siteDir = path.resolve(__dirname, "../../../src/app/(site)");
    for (const s of slugs) expect(existsSync(path.join(siteDir, s)), `${s} collides with /${s}`).toBe(false);
  });

  it("every department has at least one live tool or explicit links", () => {
    for (const d of DEPARTMENTS) {
      const live = LIVE_TOOLS.filter((t) => t.department === d.slug).length;
      expect(live > 0 || d.links.length > 0, d.slug).toBe(true);
      expect(d.links.length, `${d.slug} needs related links`).toBeGreaterThan(0);
    }
  });

  it("department content is complete and unique", () => {
    const titles = new Set<string>(), descs = new Set<string>(), h1s = new Set<string>();
    for (const d of DEPARTMENTS) {
      expect(d.name).toBe(DEPARTMENT_LABEL[d.slug]);
      expect(d.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(d.color).toBe(DEPARTMENT_COLOR[d.slug]);
      expect(d.title.length, `${d.slug} title`).toBeLessThanOrEqual(60);
      expect(d.description.length, `${d.slug} description`).toBeGreaterThanOrEqual(120);
      expect(d.description.length, `${d.slug} description`).toBeLessThanOrEqual(160);
      expect(d.tagline.length, `${d.slug} tagline`).toBeLessThanOrEqual(110);
      const paragraphs = d.sections.reduce((n, s) => n + s.body.length, 0);
      expect(paragraphs, `${d.slug} paragraphs`).toBeGreaterThanOrEqual(3);
      expect(paragraphs, `${d.slug} paragraphs`).toBeLessThanOrEqual(6);
      expect(d.faq.length, `${d.slug} faq`).toBeGreaterThanOrEqual(3);
      for (const l of d.links) expect(l.href, `${d.slug} link`).toMatch(/^\/[a-z0-9/-]*$/);
      for (const [set, v] of [[titles, d.title], [descs, d.description], [h1s, d.h1]] as const) { expect(set.has(v), v).toBe(false); set.add(v); }
      expect(getDepartment(d.slug)).toBe(d);
      expect(departmentPath(d.slug)).toBe(`/tools/${d.slug}`);
    }
    expect(getDepartment("not-a-department")).toBeUndefined();
  });

  it("department links to tools and guides point at things that exist", async () => {
    const { GUIDES } = await import("@/content/guides");
    const guideSlugs = new Set(GUIDES.map((g) => g.slug));
    const toolSlugs = new Set(LIVE_TOOLS.map((t) => t.slug));
    // /configs (community config library, spec section 17) is a real page now linked from Config Studio, so it is added here.
    const pages = new Set(["/maps", "/commands", "/guides", "/news", "/pro-settings", "/report-now", "/tools", "/esports", "/training", "/configs", "/skins", "/stickers"]);
    // Skin Intelligence added the /skins and /stickers reference hubs, which the skin department now links to.
    for (const d of DEPARTMENTS) for (const l of d.links) {
      if (l.href.startsWith("/guides/")) expect(guideSlugs.has(l.href.slice(8)), l.href).toBe(true);
      else if (l.href.startsWith("/tools/")) expect(getDepartment(l.href.slice(7)), l.href).toBeDefined();
      else expect(pages.has(l.href) || toolSlugs.has(l.href.slice(1)), l.href).toBe(true);
    }
  });
});
