import { describe, expect, it } from "vitest";
import { ACTIVE_DUTY_MAPS, AREA_ORDER, MAPS, TOTAL_CALLOUTS, VIEWBOX, getMap } from "@/content/maps";
import { zonesOverlap } from "@/tools/practice/callouts.logic";

describe("map data integrity", () => {
  it("has unique slugs and resolves them", () => {
    const slugs = MAPS.map((m) => m.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const m of MAPS) expect(getMap(m.slug)).toBe(m);
    expect(getMap("nope")).toBeUndefined();
  });

  it("lists the seven Active Duty maps", () => {
    expect(ACTIVE_DUTY_MAPS.map((m) => m.slug).sort()).toEqual(["ancient", "anubis", "cache", "dust2", "inferno", "mirage", "nuke"]);
  });

  it("counts callouts", () => {
    expect(TOTAL_CALLOUTS).toBe(MAPS.reduce((n, m) => n + m.callouts.length, 0));
  });

  for (const m of MAPS) {
    describe(m.name, () => {
      it("has 20–40 callouts with unique names and ids", () => {
        expect(m.callouts.length).toBeGreaterThanOrEqual(20);
        expect(m.callouts.length).toBeLessThanOrEqual(40);
        expect(new Set(m.callouts.map((c) => c.name.toLowerCase())).size).toBe(m.callouts.length);
        expect(new Set(m.callouts.map((c) => c.id)).size).toBe(m.callouts.length);
      });

      it("has no alias that equals another callout's name", () => {
        const names = new Set(m.callouts.map((c) => c.name.toLowerCase()));
        for (const c of m.callouts) for (const a of c.aliases) expect(names.has(a.toLowerCase()), `${c.name} alias ${a}`).toBe(false);
      });

      it("keeps every zone inside the viewBox and of usable size", () => {
        for (const c of m.callouts) {
          expect(c.x, c.name).toBeGreaterThanOrEqual(0);
          expect(c.y, c.name).toBeGreaterThanOrEqual(0);
          expect(c.x + c.w, c.name).toBeLessThanOrEqual(VIEWBOX.w);
          expect(c.y + c.h, c.name).toBeLessThanOrEqual(VIEWBOX.h);
          expect(c.w, c.name).toBeGreaterThanOrEqual(40);
          expect(c.h, c.name).toBeGreaterThanOrEqual(40);
        }
      });

      it("has no overlapping zones", () => {
        for (let i = 0; i < m.callouts.length; i++) for (let j = i + 1; j < m.callouts.length; j++) {
          expect(zonesOverlap(m.callouts[i], m.callouts[j]), `${m.callouts[i].name} overlaps ${m.callouts[j].name}`).toBe(false);
        }
      });

      it("has complete callout text and valid areas", () => {
        for (const c of m.callouts) {
          expect(AREA_ORDER).toContain(c.area);
          expect(c.description.length, c.name).toBeGreaterThan(20);
          expect(c.description.trim().endsWith("."), c.name).toBe(true);
        }
      });

      it("has spawns, both sites, valid links and metadata", () => {
        const ids = new Set(m.callouts.map((c) => c.id));
        for (const id of ["t-spawn", "ct-spawn", "a-site", "b-site"]) expect(ids.has(id), id).toBe(true);
        for (const [a, b] of m.links) { expect(ids.has(a), a).toBe(true); expect(ids.has(b), b).toBe(true); expect(a).not.toBe(b); }
        expect(m.links.length).toBeGreaterThan(10);
        expect(m.overview.length).toBeGreaterThanOrEqual(3);
        expect(m.overview.length).toBeLessThanOrEqual(5);
        expect(m.sources.length).toBeGreaterThanOrEqual(2);
        expect(m.updated).toBe("2026-12-06");
        expect(m.faq.length).toBeGreaterThanOrEqual(2);
        for (const f of m.frames ?? []) { expect(f.x + f.w).toBeLessThanOrEqual(VIEWBOX.w); expect(f.y + f.h).toBeLessThanOrEqual(VIEWBOX.h); }
      });
    });
  }
});

import { mapSeo, signatureCallouts } from "@/content/maps";

describe("map page SEO", () => {
  it("gives every map a unique title and a 120–160 character description", () => {
    const seo = MAPS.map(mapSeo);
    expect(new Set(seo.map((s) => s.title)).size).toBe(MAPS.length);
    expect(new Set(seo.map((s) => s.description)).size).toBe(MAPS.length);
    for (const s of seo) {
      expect(s.title.length, s.title).toBeLessThanOrEqual(60);
      expect(s.title.length, s.title).toBeGreaterThanOrEqual(40);
      expect(s.description.length, `${s.description} (${s.description.length})`).toBeGreaterThanOrEqual(120);
      expect(s.description.length, `${s.description} (${s.description.length})`).toBeLessThanOrEqual(160);
    }
  });

  it("picks three different signature callouts", () => {
    for (const m of MAPS) expect(new Set(signatureCallouts(m)).size).toBe(3);
  });
});
