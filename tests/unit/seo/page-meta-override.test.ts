import { describe, expect, it, vi } from "vitest";

vi.mock("@/generated/seo-overrides.json", () => ({ default: { "/vac-ban-checker": { title: "Free VAC ban lookup for Steam accounts", description: "New description." } } }));

import { pageMeta } from "@/lib/seo";

describe("pageMeta with reviewed overrides", () => {
  it("uses the applied title (absolute) and description", () => {
    const m = pageMeta({ path: "/vac-ban-checker", title: "VAC ban checker", description: "Old." });
    expect(m.title).toEqual({ absolute: "Free VAC ban lookup for Steam accounts" });
    expect(m.description).toBe("New description.");
    expect(m.openGraph?.title).toBe("Free VAC ban lookup for Steam accounts");
  });
  it("leaves other pages and noindex pages alone", () => {
    expect(pageMeta({ path: "/tools", title: "Tools", description: "d" }).title).toBe("Tools");
    expect(pageMeta({ path: "/vac-ban-checker", title: "VAC", description: "d", noindex: true }).title).toBe("VAC");
  });
});
