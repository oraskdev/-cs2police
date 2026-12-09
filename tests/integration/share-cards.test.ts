import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = { token: "" as string };
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.94" }),
  cookies: async () => ({ get: (n: string) => (n === "cs2p_session" && jar.token ? { name: n, value: jar.token } : undefined), set: () => {}, delete: () => {} }),
}));

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { buildCard, cardSources, sharedCard } from "@/lib/cards/server";
import { deleteAccount, exportUserData } from "@/lib/account";
import { DEFAULT_CROSSHAIR, encodeShareCode } from "@/tools/config/crosshair.logic";
import * as cardsRoute from "@/app/api/cards/route";
import * as cardIdRoute from "@/app/api/cards/[id]/route";
import * as previewRoute from "@/app/api/cards/preview/route";
import * as shareImage from "@/app/(site)/share/[token]/image/route";
import * as crosshairOg from "@/app/og/crosshair/route";

const sid = (i: number) => `7656119800009${String(4100 + i)}`;
const token = (i: number) => `cards-test-session-token-${String(i).padStart(4, "0")}-abcdef`;
const ORIGIN = "http://localhost:3000";
let A: User, B: User;

async function cleanup() {
  const users = await db.user.findMany({ where: { steamId: { in: [sid(0), sid(1)] } }, select: { id: true, steamId: true } });
  const ids = users.map((u) => u.id);
  await db.shareCard.deleteMany({ where: { userId: { in: ids } } });
  await db.matchRecord.deleteMany({ where: { userId: { in: ids } } });
  await db.inventorySnapshot.deleteMany({ where: { steamId: { in: [sid(0), sid(1)] } } });
  await db.inventoryExclusion.deleteMany({ where: { steamId: { in: [sid(0), sid(1)] } } });
  await db.rateLimit.deleteMany({ where: { OR: ids.map((id) => ({ key: { contains: id } })) } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  await cleanup();
  const exp = new Date(Date.now() + 86400_000);
  A = await db.user.create({ data: { steamId: sid(0), personaName: "cards-owner" } });
  B = await db.user.create({ data: { steamId: sid(1), personaName: "cards-other" } });
  await db.session.create({ data: { tokenHash: sha256(token(0)), userId: A.id, expiresAt: exp } });
  await db.session.create({ data: { tokenHash: sha256(token(1)), userId: B.id, expiresAt: exp } });
  await db.trainingResult.create({ data: { userId: A.id, kind: "reaction", score: 212, durationMs: 30000 } });
  await db.achievement.create({ data: { userId: A.id, key: "first_session" } });
  await db.savedConfig.create({ data: { userId: A.id, tool: "config-vault", name: "My xhair", data: { text: "cl_crosshair_length 4\ncl_crosshair_gap -2\ncl_crosshair_thickness 1\n" } } });
  await db.inventorySnapshot.create({ data: { steamId: sid(0), totalUsdCents: 12345, itemCount: 40, pricedCount: 30, unpricedCount: 5, nonMarketableCount: 5, topItems: [{ name: "AK-47 | Redline (Field-Tested)" }], byType: [], fetchedAt: new Date(), source: "steam_api", priceAsOf: new Date() } });
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });
beforeEach(() => { jar.token = ""; });

const as = (who: 0 | 1 | null) => { jar.token = who === null ? "" : token(who); };
const req = (url: string, method: string, body?: unknown, origin = ORIGIN) =>
  new NextRequest(new URL(url, ORIGIN), { method, headers: { origin, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = <P,>(p: P) => ({ params: Promise.resolve(p) });
const isPng = async (r: Response) => { const b = new Uint8Array(await r.arrayBuffer()); return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47; };

describe("card builders", () => {
  it("build cards from the owner's own data only", async () => {
    const m = await db.matchRecord.create({ data: { userId: A.id, playedAt: new Date("2026-12-01"), map: "mirage", result: "win", roundsWon: 13, roundsLost: 9, kills: 20, deaths: 14, assists: 4, damage: 1900, notes: "PRIVATE NOTE about teammate", mistakes: ["tilt"] } });
    const card = await buildCard(A.id, "match", m.id);
    expect(card.title).toBe("Mirage · Win 13–9");
    expect(card.source).toBe("Manual entry by the player");
    expect(JSON.stringify(card)).not.toMatch(/PRIVATE NOTE|tilt|cards-owner/);
    // Another user cannot build a card from A's match.
    await expect(buildCard(B.id, "match", m.id)).rejects.toMatchObject({ status: 404 });
    expect((await buildCard(A.id, "training_record", "reaction")).stats[0]).toEqual({ label: "Personal best", value: "212 ms" });
    expect((await buildCard(A.id, "achievement", "first_session")).title).toBe("First session");
    await expect(buildCard(A.id, "achievement", "streak_30")).rejects.toMatchObject({ status: 404 });
  });

  it("inventory cards are labelled as estimates and show the SteamID only when chosen; name is opt-in", async () => {
    const plain = await buildCard(A.id, "inventory", null);
    expect(plain.source).toMatch(/Estimate/);
    expect(plain.title).toMatch(/^Estimated value \$123\.45$/);
    expect(plain.steamId).toBeNull();
    expect(plain.owner).toBeNull();
    const chosen = await buildCard(A.id, "inventory", null, { showSteamId: true, showName: true });
    expect(chosen.steamId).toBe(sid(0));
    expect(chosen.owner).toBe("cards-owner");
    await expect(buildCard(B.id, "inventory", null)).rejects.toMatchObject({ status: 404 });
  });

  it("lists only the owner's sources", async () => {
    const s = await cardSources(A.id);
    expect(s.crosshairs.map((c) => c.label)).toEqual(["My xhair"]);
    expect((await cardSources(B.id)).crosshairs).toEqual([]);
  });
});

describe("share links", () => {
  it("require sign-in; create, view, revoke (owner only)", async () => {
    as(null);
    expect((await cardsRoute.POST(req("/api/cards", "POST", { kind: "training_progress" }), ctx({}))).status).toBe(401);
    as(0);
    const r = await cardsRoute.POST(req("/api/cards", "POST", { kind: "training_progress" }), ctx({}));
    expect(r.status).toBe(201);
    const { card } = await r.json();
    expect(card.token).toMatch(/^[a-f0-9]{32}$/);

    const img = await shareImage.GET(req(`/share/${card.token}/image`, "GET"), ctx({ token: card.token }));
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/png");
    expect(img.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(await isPng(img)).toBe(true);

    // Another user cannot revoke it.
    as(1);
    expect((await cardIdRoute.DELETE(req(`/api/cards/${card.id}`, "DELETE"), ctx({ id: card.id }))).status).toBe(404);
    expect(await sharedCard(card.token)).not.toBeNull();
    as(0);
    expect((await cardIdRoute.DELETE(req(`/api/cards/${card.id}`, "DELETE"), ctx({ id: card.id }))).status).toBe(200);
    expect(await sharedCard(card.token)).toBeNull();
    expect((await shareImage.GET(req(`/share/${card.token}/image`, "GET"), ctx({ token: card.token }))).status).toBe(404);
    // The list keeps the revoked row without its token.
    const list = await (await cardsRoute.GET(req("/api/cards", "GET"), ctx({}))).json();
    expect(list.cards.find((c: { id: string }) => c.id === card.id)).toMatchObject({ token: null });
  });

  it("unknown or malformed tokens 404", async () => {
    expect(await sharedCard("0".repeat(32))).toBeNull();
    expect(await sharedCard("ABCDEF")).toBeNull();
    expect((await shareImage.GET(req("/share/x/image", "GET"), ctx({ token: "x" }))).status).toBe(404);
  });

  it("owner preview is a private PNG; other users cannot preview someone else's items", async () => {
    as(null);
    expect((await previewRoute.GET(req("/api/cards/preview?kind=training_progress", "GET"), ctx({}))).status).toBe(401);
    as(0);
    const p = await previewRoute.GET(req("/api/cards/preview?kind=crosshair&ref=" + (await db.savedConfig.findFirstOrThrow({ where: { userId: A.id } })).id + "&download=1", "GET"), ctx({}));
    expect(p.status).toBe(200);
    expect(p.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(p.headers.get("content-disposition")).toMatch(/attachment/);
    expect(await isPng(p)).toBe(true);
    const m = await db.matchRecord.findFirstOrThrow({ where: { userId: A.id } });
    as(1);
    expect((await previewRoute.GET(req(`/api/cards/preview?kind=match&ref=${m.id}`, "GET"), ctx({}))).status).toBe(404);
  });

  it("public crosshair cards render from a share code with public cache headers", async () => {
    const code = encodeShareCode({ ...DEFAULT_CROSSHAIR, length: 6 });
    const r = await crosshairOg.GET(req(`/og/crosshair?code=${code}`, "GET"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("cache-control")).toMatch(/^public, max-age=3600, s-maxage=86400/);
    expect(await isPng(r)).toBe(true);
    expect((await crosshairOg.GET(req("/og/crosshair?code=nope", "GET"))).status).toBe(404);
  });

  it("export lists share cards without tokens; deletion removes them", async () => {
    as(0);
    const { card } = await (await cardsRoute.POST(req("/api/cards", "POST", { kind: "achievement", ref: "first_session" }), ctx({}))).json();
    const ex = await exportUserData(A.id);
    expect(ex.shareCards.length).toBeGreaterThan(0);
    expect(JSON.stringify(ex.shareCards)).not.toContain(card.token);
    await deleteAccount(A.id);
    expect(await db.shareCard.count({ where: { userId: A.id } })).toBe(0);
    expect(await sharedCard(card.token)).toBeNull();
  });
});
