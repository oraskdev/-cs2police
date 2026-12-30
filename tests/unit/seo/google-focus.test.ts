import { describe, expect, it } from "vitest";
import { hiddenFromGoogle, newsKept, withoutGoogle } from "@/lib/google-focus";
import { pageMeta } from "@/lib/seo";

const day = 86_400_000;

describe("pages offered to Google", () => {
  it("hides skin details, lineup details and translations, and keeps every hub, tool and guide", () => {
    for (const p of ["/skins/ak-47-redline", "/lineups/mirage/ct-smoke-1", "/tr", "/tr/news/x", "/zh/report-now"]) expect(hiddenFromGoogle(p), p).toBe(true);
    for (const p of ["/", "/skins", "/lineups", "/lineups/mirage", "/rp", "/tools", "/cs2-report-bot", "/guides/x", "/commands/noclip", "/maps/mirage/training", "/news", "/news/x", "/trade"]) expect(hiddenFromGoogle(p), p).toBe(false);
  });

  it("a section can be switched back on", () => {
    expect(hiddenFromGoogle("/tr/news/x", { skinDetails: false, lineupDetails: false, translations: true })).toBe(false);
  });

  it("tells only Google to stay away", () => {
    const m = pageMeta({ title: "T", description: "D", path: "/lineups/mirage/ct-smoke-1" });
    expect(m.robots).toMatchObject({ index: true, follow: true, googleBot: { index: false, follow: true } });
    expect(pageMeta({ title: "T", description: "D", path: "/tools" }).robots).not.toHaveProperty("googleBot");
    const priv = pageMeta({ title: "T", description: "D", path: "/x", noindex: true });
    expect(withoutGoogle(priv)).toBe(priv);
  });

  it("keeps a story for a week, then only if Google indexed it", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    const story = (age: number) => ({ publishedAt: new Date(now - age * day), createdAt: new Date(now) });
    expect(newsKept(story(6), false, now)).toBe(true);
    expect(newsKept(story(8), false, now)).toBe(false);
    expect(newsKept(story(60), true, now)).toBe(true);
    expect(newsKept({ publishedAt: null, createdAt: new Date(now) }, false, now)).toBe(true);
  });
});
