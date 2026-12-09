import { afterEach, describe, expect, it, vi } from "vitest";
import { createVerify, generateKeyPairSync } from "node:crypto";
import {
  GSC_SCOPE, GSC_TOKEN_URI, addDaysIso, buildJwt, clearGscTokenCache, dailySeries, decliningPages, getAccessToken, gscPeriods, lowCtr,
  newQueries, parseGscDays, parseRows, parseServiceAccount, pctChange, preliminaryDays, strikingDistance, totals,
} from "@/lib/gsc";
import { redactProviderText } from "@/lib/usage";
import { MALFORMED, PAGE_CUR, PAGE_PREV, QUERY_CUR, QUERY_PREV, dateRows } from "../../fixtures/gsc";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const SA_JSON = JSON.stringify({ type: "service_account", client_email: "reader@test-project.iam.gserviceaccount.com", private_key: privateKey, token_uri: "https://evil.example/token" });
const decode = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

afterEach(() => { vi.unstubAllGlobals(); clearGscTokenCache(); });

describe("service-account credentials", () => {
  it("accepts raw JSON and base64, rejects anything else", () => {
    const raw = parseServiceAccount(SA_JSON);
    expect(raw?.clientEmail).toBe("reader@test-project.iam.gserviceaccount.com");
    expect(parseServiceAccount(Buffer.from(SA_JSON).toString("base64"))).toEqual(raw);
    // Private keys pasted with literal \n sequences (common in env vars) still work.
    expect(parseServiceAccount(JSON.stringify({ client_email: "a@b.iam.gserviceaccount.com", private_key: privateKey.replace(/\n/g, "\\n") }))?.privateKey).toContain("\n");
    expect(parseServiceAccount("not json")).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ client_email: "a@b.co" }))).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ client_email: "nope", private_key: privateKey }))).toBeNull();
  });
});

describe("JWT assertion", () => {
  it("is a valid RS256 JWT with the read-only scope, verifiable with the public key", () => {
    const sa = parseServiceAccount(SA_JSON)!;
    const jwt = buildJwt(sa, 1_800_000_000);
    const [h, c, sig] = jwt.split(".");
    expect(decode(h)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decode(c)).toEqual({ iss: sa.clientEmail, scope: GSC_SCOPE, aud: GSC_TOKEN_URI, iat: 1_800_000_000, exp: 1_800_003_600 });
    expect(GSC_SCOPE).toBe("https://www.googleapis.com/auth/webmasters.readonly");
    expect(createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(sig, "base64url"))).toBe(true);
    // Tampering with the claims breaks the signature.
    const forged = Buffer.from(JSON.stringify({ ...decode(c), scope: "https://www.googleapis.com/auth/webmasters" })).toString("base64url");
    expect(createVerify("RSA-SHA256").update(`${h}.${forged}`).verify(publicKey, Buffer.from(sig, "base64url"))).toBe(false);
  });

  it("ignores token_uri from the key file and caches the access token until shortly before expiry", async () => {
    const sa = parseServiceAccount(SA_JSON)!;
    const calls: { url: string; body: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      return new Response(JSON.stringify({ access_token: "ya29.test-token", expires_in: 3600, token_type: "Bearer" }), { status: 200, headers: { "content-type": "application/json" } });
    }));
    const t0 = 1_800_000_000_000;
    expect(await getAccessToken(sa, t0)).toBe("ya29.test-token");
    expect(await getAccessToken(sa, t0 + 30 * 60_000)).toBe("ya29.test-token");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(GSC_TOKEN_URI);
    const form = new URLSearchParams(calls[0].body);
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    expect(form.get("assertion")?.split(".")).toHaveLength(3);
    await getAccessToken(sa, t0 + 3600_000 - 30_000); // inside the 60 s safety margin → refresh
    expect(calls).toHaveLength(2);
  });

  it("surfaces the HTTP status when Google rejects the token request", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })));
    await expect(getAccessToken(parseServiceAccount(SA_JSON)!)).rejects.toMatchObject({ status: 400 });
  });
});

describe("response parsing", () => {
  it("parses rows and drops or zeroes malformed values", () => {
    expect(parseRows(QUERY_CUR)).toHaveLength(6);
    expect(parseRows({})).toEqual([]);
    expect(parseRows(null)).toEqual([]);
    const m = parseRows(MALFORMED);
    expect(m).toHaveLength(2);
    expect(m[0]).toEqual({ keys: ["ok"], clicks: 0, impressions: 5, ctr: 0.1, position: 0 });
    expect(m[1].keys).toEqual([]);
  });
});

describe("periods, totals and preliminary days", () => {
  it("ends yesterday (UTC) and compares with the same-length period before", () => {
    const p = gscPeriods(28, new Date("2026-12-09T15:00:00Z"));
    expect(p.cur).toEqual({ start: "2026-11-11", end: "2026-12-08" });
    expect(p.prev).toEqual({ start: "2026-10-14", end: "2026-11-10" });
    expect(gscPeriods(7, new Date("2026-03-02T00:00:00Z")).cur).toEqual({ start: "2026-02-23", end: "2026-03-01" });
    expect(parseGscDays("90")).toBe(90);
    expect(parseGscDays("13")).toBe(28);
    expect(parseGscDays(undefined)).toBe(28);
  });

  it("sums clicks/impressions, derives CTR and impression-weighted position", () => {
    const t = totals(parseRows(QUERY_CUR));
    expect(t.clicks).toBe(131);
    expect(t.impressions).toBe(4080);
    expect(t.ctr).toBeCloseTo(131 / 4080, 10);
    const w = (3.2 * 2000 + 8.1 * 1500 + 14.6 * 400 + 22.4 * 90 + 31.2 * 30 + 10.4 * 60) / 4080;
    expect(t.position).toBeCloseTo(w, 10);
    expect(totals([])).toEqual({ clicks: 0, impressions: 0, ctr: 0, position: 0 });
    expect(pctChange(120, 100)).toBeCloseTo(0.2);
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(0, 0)).toBe(0);
  });

  it("marks days in 'all' but not in 'final' as preliminary, with a 3-day fallback", () => {
    const p = { start: "2026-12-01", end: "2026-12-07" };
    const all = parseRows(dateRows("2026-12-01", 7)).map((r) => r.keys[0]);
    const fin = parseRows(dateRows("2026-12-01", 7, 2)).map((r) => r.keys[0]);
    expect(preliminaryDays(all, fin, p)).toEqual(["2026-12-06", "2026-12-07"]);
    expect(preliminaryDays(all, all, p)).toEqual([]);
    expect(preliminaryDays(all, null, p)).toEqual(["2026-12-05", "2026-12-06", "2026-12-07"]);
  });

  it("builds a dense daily series with zero for missing days", () => {
    const s = dailySeries(parseRows(dateRows("2026-12-02", 2)), { start: "2026-12-01", end: "2026-12-04" });
    expect(s.map((x) => [x.date, x.clicks])).toEqual([["2026-12-01", 0], ["2026-12-02", 10], ["2026-12-03", 11], ["2026-12-04", 0]]);
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("opportunities", () => {
  const qc = parseRows(QUERY_CUR), qp = parseRows(QUERY_PREV);
  it("high impressions + low CTR", () => {
    expect(lowCtr(qc).map((o) => o.key)).toEqual(["cs2 crosshair codes", "cs2 sensitivity converter"]);
  });
  it("positions 11–30", () => {
    expect(strikingDistance(qc).map((o) => o.key)).toEqual(["cs2 sensitivity converter", "cs2 trust factor"]);
  });
  it("pages with declining clicks, biggest loss first", () => {
    const d = decliningPages(parseRows(PAGE_CUR), parseRows(PAGE_PREV));
    expect(d.map((x) => [x.key, x.prevClicks, x.curClicks])).toEqual([
      ["https://example.test/crosshair", 20, 4],
      ["https://example.test/report", 100, 90],
      ["https://example.test/gone", 6, 0],
    ]);
    expect(d[0].change).toBeCloseTo(-0.8);
  });
  it("new queries: present now, absent before", () => {
    expect(newQueries(qc, qp).map((o) => o.key)).toEqual(["new query only now"]);
    expect(newQueries(qc, qc)).toEqual([]);
  });
});

describe("secret redaction in provider text", () => {
  it("removes keys from query strings, bot tokens from paths and auth headers", () => {
    const s = redactProviderText("GET https://api.steampowered.com/x?key=ABCDEF123456&steamids=1 https://api.telegram.org/bot123456:AAE-secret_token/getMe Authorization: Bearer sk-live-abcdefgh12345 Bot MTIzNDU2.Nzg5.secret assertion=eyJhbGciOi.x.y");
    for (const secret of ["ABCDEF123456", "AAE-secret_token", "sk-live-abcdefgh12345", "MTIzNDU2.Nzg5.secret", "eyJhbGciOi"]) expect(s).not.toContain(secret);
    expect(s).toContain("steamids=1");
  });
});
