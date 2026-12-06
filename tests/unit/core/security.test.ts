import { describe, expect, it } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { decrypt, encrypt, hmac, publicId, safeEqual, visitorHash } from "@/lib/crypto";
import { signIpn, sortKeys, verifyIpn } from "@/lib/payments/nowpayments";
import { can, PERMISSIONS, SENSITIVE, type Permission } from "@/lib/rbac";
import { redact } from "@/lib/audit";
import { slugify, validateDraft } from "@/lib/news";
import { safeNext, buildLoginRedirect, readStateCookie } from "@/lib/steam/openid";
import { discordCommand, telegramReply, verifyDiscord } from "@/lib/distribution";
import { toCsv } from "@/lib/http";

describe("field encryption", () => {
  it("round-trips and never stores plaintext", () => {
    const blob = encrypt("match 3, round 7 — synthetic evidence");
    expect(blob).not.toContain("synthetic");
    expect(decrypt(blob)).toBe("match 3, round 7 — synthetic evidence");
    expect(encrypt("x")).not.toBe(encrypt("x")); // random IV
  });
  it("rejects tampered ciphertext", () => {
    const blob = encrypt("secret");
    const bad = blob.slice(0, -4) + (blob.endsWith("AAAA") ? "BBBB" : "AAAA");
    expect(() => decrypt(bad)).toThrow();
  });
  it("hashes are purpose-separated and visitor hashes rotate daily", () => {
    expect(hmac("a", "p1")).not.toBe(hmac("a", "p2"));
    expect(visitorHash("1.2.3.4", "ua", "2026-01-01")).not.toBe(visitorHash("1.2.3.4", "ua", "2026-01-02"));
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(publicId("CSP")).toMatch(/^CSP-[A-Z0-9]{10}$/);
  });
});

describe("NOWPayments IPN signature", () => {
  const payload = { payment_status: "finished", payment_id: 1, order_id: "ORD-1", fee: { withdrawalFee: 0, currency: "ltc", depositFee: 0.1 }, price_amount: 2.99 };
  it("signs over recursively sorted keys", () => {
    expect(JSON.stringify(sortKeys({ b: 1, a: { d: 1, c: 2 } }))).toBe('{"a":{"c":2,"d":1},"b":1}');
    const reordered = { price_amount: 2.99, order_id: "ORD-1", fee: { currency: "ltc", depositFee: 0.1, withdrawalFee: 0 }, payment_id: 1, payment_status: "finished" };
    expect(signIpn(payload, "s")).toBe(signIpn(reordered, "s"));
  });
  it("accepts a valid signature and rejects forged, missing or wrong-secret ones", () => {
    const sig = signIpn(payload, "test-ipn-secret");
    expect(verifyIpn(payload, sig, "test-ipn-secret")).toBe(true);
    expect(verifyIpn({ ...payload, price_amount: 0.01 }, sig, "test-ipn-secret")).toBe(false);
    expect(verifyIpn(payload, signIpn(payload, "other"), "test-ipn-secret")).toBe(false);
    expect(verifyIpn(payload, null, "test-ipn-secret")).toBe(false);
    expect(verifyIpn(payload, "", "test-ipn-secret")).toBe(false);
    expect(verifyIpn(payload, sig, undefined)).toBe(false);
  });
});

describe("RBAC matrix", () => {
  it("ordinary users hold no admin permission", () => {
    for (const p of Object.keys(PERMISSIONS) as Permission[]) expect(can("USER", p), p).toBe(false);
    expect(can(null, "admin.access")).toBe(false);
  });
  it("owner holds every permission and only the owner manages staff / assigns roles", () => {
    for (const p of Object.keys(PERMISSIONS) as Permission[]) expect(can("OWNER", p), p).toBe(true);
    for (const r of ["ADMIN", "SUPPORT", "CONTENT_EDITOR", "ANALYST"] as const) expect(can(r, "staff.manage")).toBe(false);
  });
  it("least privilege for limited roles", () => {
    expect(can("ANALYST", "finance.manage")).toBe(false);
    expect(can("ANALYST", "settings.write")).toBe(false);
    expect(can("CONTENT_EDITOR", "users.delete")).toBe(false);
    expect(can("SUPPORT", "settings.write")).toBe(false);
    expect(can("SUPPORT", "roles.assign")).toBe(false);
  });
  it("sensitive actions are a subset of known permissions", () => {
    for (const p of SENSITIVE) expect(Object.keys(PERMISSIONS)).toContain(p);
  });
});

describe("audit redaction", () => {
  it("masks secrets, tokens, emails and evidence at any depth", () => {
    const r = redact({ email: "a@b.c", nested: { totpSecret: "X", apiToken: "t", fine: 1 }, evidenceEnc: "blob", name: "ok" }) as Record<string, unknown>;
    expect(JSON.stringify(r)).not.toMatch(/a@b\.c|"X"|blob/);
    expect((r.nested as Record<string, unknown>).fine).toBe(1);
    expect(r.name).toBe("ok");
  });
});

describe("AI draft source gate", () => {
  const source = "Release Notes for 12/1/2026. Fixed a bug where smoke grenades would not render at 64 players. Adjusted the price of the M4A1-S to 2900. Map Mirage: fixed clipping near A ramp. Misc stability fixes for the workshop tools were added in this build of the game.";
  const body = "## What changed\n\n" + "Valve shipped a small maintenance update. ".repeat(10) + "The M4A1-S now costs 2900 according to the notes. " + "Smoke rendering was repaired for busy servers. ".repeat(8) + "\n\n## Why it matters\n\n" + "Players on Mirage should see fewer clipping problems near the A site ramp area. ".repeat(4);
  const good = { title: "CS2 update: smoke rendering fix and M4A1-S price", description: "Valve's latest Counter-Strike 2 patch repairs smoke rendering, changes the M4A1-S price and fixes clipping on Mirage.", body };
  it("passes a source-backed draft", () => expect(validateDraft(good, source)).toEqual({ ok: true, issues: [] }));
  it("blocks numbers that are not in the source", () => {
    const r = validateDraft({ ...good, body: body + " The AK-47 now costs 2500." }, source);
    expect(r.ok).toBe(false);
    expect(r.issues.join()).toMatch(/2500/);
  });
  it("blocks thin or unstructured drafts", () => {
    expect(validateDraft({ ...good, body: "## What changed\n\nShort." }, source).ok).toBe(false);
    expect(validateDraft({ ...good, body: body.replace("## What changed", "## Stuff") }, source).ok).toBe(false);
    expect(validateDraft({ ...good, title: "Hi" }, source).ok).toBe(false);
  });
  it("slugifies safely", () => {
    expect(slugify("Counter-Strike 2 Update — 12/1/2026!")).toBe("counter-strike-2-update-12-1-2026");
    expect(slugify("../../etc/passwd")).toBe("etc-passwd");
    expect(slugify("!!!")).toBe("update");
  });
});

describe("OpenID state and redirect safety", () => {
  it("only allows same-site relative next paths", () => {
    expect(safeNext("/dashboard")).toBe("/dashboard");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", null, undefined]) expect(safeNext(bad as string)).not.toMatch(/evil|javascript/);
  });
  it("state cookie is signed and tamper-evident", () => {
    const r = buildLoginRedirect("/dashboard");
    expect(r.url).toContain("https://steamcommunity.com/openid/login?");
    expect(new URL(r.url).searchParams.get("openid.realm")).toBe("http://localhost:3000");
    expect(readStateCookie(r.stateCookie)).toEqual({ state: r.state, next: "/dashboard" });
    expect(readStateCookie(r.stateCookie.replace(/.$/, (c) => (c === "a" ? "b" : "a")))).toBeNull();
    expect(readStateCookie(undefined)).toBeNull();
    expect(readStateCookie("garbage")).toBeNull();
  });
});

describe("distribution endpoints", () => {
  it("verifies Discord Ed25519 signatures", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const pubHex = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
    const body = '{"type":1}', ts = "1700000000";
    const sig = sign(null, Buffer.from(ts + body), privateKey).toString("hex");
    expect(verifyDiscord(body, sig, ts, pubHex)).toBe(true);
    expect(verifyDiscord(body + " ", sig, ts, pubHex)).toBe(false);
    expect(verifyDiscord(body, sig, "1700000001", pubHex)).toBe(false);
    expect(verifyDiscord(body, null, ts, pubHex)).toBe(false);
    expect(verifyDiscord(body, sig, ts, undefined)).toBe(false);
    expect(verifyDiscord(body, "zz", ts, pubHex)).toBe(false);
  });
  it("discord replies are always ephemeral and never promise outcomes", async () => {
    const r = await discordCommand("edpi", [{ name: "dpi", value: 800 }, { name: "sens", value: 1 }]);
    expect(r.flags).toBe(64);
    expect(r.content).toContain("eDPI: **800**");
    expect(r.content).toContain("52.0 cm/360");
    expect((await discordCommand("edpi", [{ name: "dpi", value: -1 }, { name: "sens", value: 1 }])).content).toMatch(/positive/);
    expect((await discordCommand("nope", [])).flags).toBe(64);
  });
  it("telegram is opt-in with a working unsubscribe", () => {
    expect(telegramReply("/start").action).toBe("subscribe");
    expect(telegramReply("/stop").action).toBe("unsubscribe");
    expect(telegramReply("hello").action).toBeNull();
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formula injection and quotes fields", () => {
    const csv = toCsv([{ a: "=HYPERLINK(\"x\")", b: 'say "hi", ok', c: "+1", d: "@x", e: "-2" }]);
    const line = csv.split("\n")[1];
    expect(line).not.toMatch(/(^|,)"?[=+@-]/);
    expect(line).toContain('""hi""');
  });
});
