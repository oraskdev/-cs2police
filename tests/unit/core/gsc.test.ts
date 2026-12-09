import { createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GSC_SCOPE, GSC_TOKEN_URL, GscConfigError, buildJwtClaims, buildOpportunities, expectedCtr, googleErrorMessage,
  gscWindows, kpiDeltas, parseServiceAccount, resolveSiteUrl, signJwt, thresholds, type GscRow,
} from "@/lib/admin/gsc-core";

// A throwaway key generated for this test run only.
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const sa = { type: "service_account", client_email: "bot@test-project.iam.gserviceaccount.com", private_key: pem };

const row = (keys: string[], clicks: number, impressions: number, position: number): GscRow => ({ keys, clicks, impressions, ctr: impressions ? clicks / impressions : 0, position });

describe("parseServiceAccount", () => {
  it("returns null when unset", () => {
    expect(parseServiceAccount(undefined)).toBeNull();
    expect(parseServiceAccount("  ")).toBeNull();
  });
  it("accepts raw JSON and base64 JSON identically", () => {
    const raw = JSON.stringify(sa);
    const a = parseServiceAccount(raw)!, b = parseServiceAccount(Buffer.from(raw).toString("base64"))!;
    expect(a).toEqual(b);
    expect(a.client_email).toBe(sa.client_email);
    expect(a.token_uri).toBe(GSC_TOKEN_URL);
  });
  it("unescapes \\n in a pasted private key", () => {
    const flat = JSON.stringify({ ...sa, private_key: pem.replace(/\n/g, "\\n") });
    expect(parseServiceAccount(flat)!.private_key).toContain("\n");
  });
  it("rejects garbage without echoing the value", () => {
    expect(() => parseServiceAccount("not-json-$$$")).toThrow(GscConfigError);
    expect(() => parseServiceAccount("{\"client_email\":\"secret-value\"}")).toThrow(/^(?!.*secret-value)/);
    expect(() => parseServiceAccount(JSON.stringify({ client_email: "a@b.c" }))).toThrow(/private_key/);
  });
  it("ignores a non-Google token_uri", () => {
    expect(parseServiceAccount(JSON.stringify({ ...sa, token_uri: "https://evil.example/token" }))!.token_uri).toBe(GSC_TOKEN_URL);
    expect(parseServiceAccount(JSON.stringify({ ...sa, token_uri: "https://oauth2.googleapis.com/token" }))!.token_uri).toBe("https://oauth2.googleapis.com/token");
  });
});

describe("resolveSiteUrl", () => {
  it("prefers GSC_SITE_URL, then GSC_PROPERTY, then origin + /", () => {
    expect(resolveSiteUrl("https://a.com/", "sc-domain:b.com", "https://c.com")).toBe("https://a.com/");
    expect(resolveSiteUrl(undefined, "sc-domain:b.com", "https://c.com")).toBe("sc-domain:b.com");
    expect(resolveSiteUrl("", undefined, "https://c.com/")).toBe("https://c.com/");
    expect(resolveSiteUrl("https://a.com", undefined, "x")).toBe("https://a.com/");
  });
});

describe("JWT", () => {
  it("builds the claims from the service account", () => {
    const c = buildJwtClaims(parseServiceAccount(JSON.stringify(sa))!, 1_700_000_000);
    expect(c).toEqual({ iss: sa.client_email, scope: GSC_SCOPE, aud: GSC_TOKEN_URL, iat: 1_700_000_000, exp: 1_700_003_600 });
  });
  it("signs a verifiable RS256 token", () => {
    const jwt = signJwt(parseServiceAccount(JSON.stringify(sa))!, 1_700_000_000);
    const [h, p, s] = jwt.split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    expect(JSON.parse(Buffer.from(p, "base64url").toString()).iss).toBe(sa.client_email);
    expect(createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(s, "base64url"))).toBe(true);
  });
});

describe("googleErrorMessage", () => {
  it("keeps status and Google's message, strips tokens", () => {
    expect(googleErrorMessage(403, JSON.stringify({ error: { message: "User does not have sufficient permission" } }))).toBe("Google API HTTP 403: User does not have sufficient permission");
    expect(googleErrorMessage(400, JSON.stringify({ error: "invalid_grant", error_description: "Bad ya29.abc-DEF token" }))).toBe("Google API HTTP 400: Bad [token] token");
    expect(googleErrorMessage(500, "<html>")).toBe("Google API HTTP 500");
  });
});

describe("gscWindows", () => {
  // Changed on purpose: the window now ends yesterday (preliminary data included) so a new site is not shown as "No data".
  it("ends yesterday and uses two adjacent 28-day windows", () => {
    expect(gscWindows(new Date("2026-12-09T15:00:00Z"))).toEqual({ cur: { start: "2026-11-11", end: "2026-12-08" }, prev: { start: "2026-10-14", end: "2026-11-10" } });
  });
});

describe("expectedCtr", () => {
  it("follows the typical curve and interpolates", () => {
    expect(expectedCtr(1)).toBe(0.28);
    expect(expectedCtr(0.5)).toBe(0.28);
    expect(expectedCtr(3)).toBeCloseTo(0.11);
    expect(expectedCtr(1.5)).toBeCloseTo(0.215);
    expect(expectedCtr(10)).toBeCloseTo(0.03);
    expect(expectedCtr(15)).toBeCloseTo(0.02);
    expect(expectedCtr(40)).toBe(0.005);
    for (let p = 1; p < 30; p += 0.5) expect(expectedCtr(p + 0.5)).toBeLessThanOrEqual(expectedCtr(p));
  });
});

describe("kpiDeltas", () => {
  it("computes relative and absolute changes", () => {
    const d = kpiDeltas({ clicks: 150, impressions: 1000, ctr: 0.15, position: 8 }, { clicks: 100, impressions: 2000, ctr: 0.05, position: 10 });
    expect(d.clicks).toBeCloseTo(0.5); expect(d.impressions).toBeCloseTo(-0.5); expect(d.ctr).toBeCloseTo(0.1); expect(d.position).toBeCloseTo(-2);
    expect(kpiDeltas(null, null).clicks).toBeNull();
  });
});

describe("buildOpportunities", () => {
  it("scales thresholds with site size", () => {
    expect(thresholds(1000, 100)).toEqual({ minImpressions: 20, minPrevClicks: 10 });
    expect(thresholds(100_000, 10_000)).toEqual({ minImpressions: 500, minPrevClicks: 50 });
  });

  const base = { totalImpressions: 1000, totalPrevClicks: 100, pagesCur: [] as GscRow[], pagesPrev: [] as GscRow[] };

  it("finds striking-distance queries and ignores low-volume ones", () => {
    const o = buildOpportunities({ ...base, queryPage: [row(["vac check", "https://x/a"], 2, 400, 8), row(["rare", "https://x/b"], 0, 5, 8), row(["top", "https://x/c"], 100, 300, 1.2)] });
    const s = o.filter((x) => x.kind === "striking");
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ page: "https://x/a", query: "vac check" });
    expect(s[0].gain).toBeCloseTo(400 * (0.11 - 0.005), 0);
    expect(s[0].action).toContain("vac check");
  });

  it("flags low CTR against the curve only on page one", () => {
    const o = buildOpportunities({ ...base, queryPage: [row(["q1", "https://x/a"], 4, 400, 2), row(["q2", "https://x/b"], 60, 400, 2), row(["q3", "https://x/c"], 0, 400, 14)] });
    const l = o.filter((x) => x.kind === "low_ctr");
    expect(l.map((x) => x.query)).toEqual(["q1"]);
    expect(l[0].action).toMatch(/title and meta description/);
  });

  it("detects decaying pages (≥30% drop with volume)", () => {
    const o = buildOpportunities({ ...base, queryPage: [], pagesPrev: [row(["https://x/a"], 100, 1000, 5), row(["https://x/b"], 100, 1000, 5), row(["https://x/c"], 5, 100, 5)], pagesCur: [row(["https://x/a"], 40, 900, 6), row(["https://x/b"], 80, 1000, 5)] });
    expect(o.filter((x) => x.kind === "decay")).toEqual([expect.objectContaining({ page: "https://x/a", gain: 60 })]);
  });

  it("counts a page that vanished as fully decayed", () => {
    const o = buildOpportunities({ ...base, queryPage: [], pagesPrev: [row(["https://x/gone"], 50, 500, 5)], pagesCur: [] });
    expect(o[0]).toMatchObject({ kind: "decay", gain: 50 });
  });

  it("detects cannibalization and picks the strongest page as target", () => {
    const o = buildOpportunities({ ...base, queryPage: [row(["faceit level", "https://x/a"], 1, 200, 9), row(["faceit level", "https://x/b"], 5, 150, 7), row(["solo", "https://x/c"], 1, 300, 9)] });
    const c = o.filter((x) => x.kind === "cannibal");
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ query: "faceit level", page: "https://x/b" });
    expect(c[0].action).toContain("https://x/a");
  });

  it("sorts by estimated gain and respects the limit", () => {
    const rows = Array.from({ length: 30 }, (_, i) => row([`q${i}`, `https://x/${i}`], 0, 100 + i * 10, 6));
    const o = buildOpportunities({ ...base, queryPage: rows }, 10);
    expect(o).toHaveLength(10);
    for (let i = 1; i < o.length; i++) expect(o[i - 1].gain).toBeGreaterThanOrEqual(o[i].gain);
  });
});
