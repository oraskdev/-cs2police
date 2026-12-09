import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The session cookie the route handlers see is whatever `jar.token` holds for the current request.
const jar = { token: "" as string };
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.41" }),
  cookies: async () => ({ get: (n: string) => (n === "cs2p_session" && jar.token ? { name: n, value: jar.token } : undefined), set: () => {}, delete: () => {} }),
}));

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { favoriteCounts, isValidFavorite, mergeFavorites } from "@/lib/favorites";
import { dedupeFavorites, moveFavorite } from "@/lib/favorites-shared";
import { exportUserData } from "@/lib/account";
import { DELETE, GET, POST, PUT } from "@/app/api/me/favorites/route";

// Synthetic accounts only.
const SID = { a: "76561198000041001", b: "76561198000041002" };
const TOKEN = { a: "fav-test-session-token-alpha-0001", b: "fav-test-session-token-bravo-0002" };
const ORIGIN = "http://localhost:3000";
let A: User, B: User;

async function cleanup() {
  const users = await db.user.findMany({ where: { steamId: { in: Object.values(SID) } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (!ids.length) return;
  await db.rateLimit.deleteMany({ where: { key: { in: ids.map((id) => `fav:${id}`) } } });
  await db.user.deleteMany({ where: { id: { in: ids } } }); // sessions and favorites cascade
}

beforeAll(async () => {
  await cleanup();
  const mk = (steamId: string, name: string) => db.user.create({ data: { steamId, personaName: `fav-test-${name}`, profileUrl: `https://steamcommunity.com/profiles/${steamId}` } });
  A = await mk(SID.a, "alpha");
  B = await mk(SID.b, "bravo");
  const exp = new Date(Date.now() + 86400_000);
  await db.session.create({ data: { tokenHash: sha256(TOKEN.a), userId: A.id, expiresAt: exp } });
  await db.session.create({ data: { tokenHash: sha256(TOKEN.b), userId: B.id, expiresAt: exp } });
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });
beforeEach(() => { jar.token = ""; });

type Fav = { kind: string; ref: string; position: number };
const ctx = { params: Promise.resolve({}) };
function req(method: string, payload?: unknown, origin: string | null = ORIGIN) {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (origin) h.origin = origin;
  return new NextRequest(`${ORIGIN}/api/me/favorites`, { method, headers: h, body: payload === undefined ? undefined : JSON.stringify(payload) });
}
async function call(as: "a" | "b" | null, method: "GET" | "POST" | "DELETE" | "PUT", payload?: unknown, origin?: string | null) {
  jar.token = as ? TOKEN[as] : "";
  const fn = { GET, POST, DELETE, PUT }[method];
  const r = await fn(req(method, payload, origin === undefined ? ORIGIN : origin), ctx);
  const j = (await r.json()) as { favorites?: Fav[]; merged?: number; code?: string };
  return { status: r.status, ...j };
}
const refs = (f: Fav[] | undefined, kind = "tool") => (f ?? []).filter((x) => x.kind === kind).map((x) => x.ref);

describe("favorites API", () => {
  it("requires a signed-in session", async () => {
    expect((await call(null, "GET")).status).toBe(401);
    expect((await call(null, "POST", { kind: "tool", ref: "edpi-calculator" })).status).toBe(401);
    expect((await call(null, "PUT", { kind: "tool", refs: [] })).status).toBe(401);
    expect((await call(null, "DELETE", { all: true })).status).toBe(401);
  });

  it("blocks cross-site writes (CSRF) even with a valid session", async () => {
    for (const m of ["POST", "PUT", "DELETE"] as const) {
      const r = await call("a", m, { kind: "tool", ref: "edpi-calculator" }, "https://evil.example");
      expect(r.status).toBe(403);
      expect(r.code).toBe("csrf");
      expect((await call("a", m, { kind: "tool", ref: "edpi-calculator" }, null)).status).toBe(403);
    }
    expect(await db.userFavorite.count({ where: { userId: A.id } })).toBe(0);
  });

  it("adds, lists and removes favorites; rejects unknown items and malformed bodies", async () => {
    expect((await call("a", "POST", { kind: "tool", ref: "edpi-calculator" })).status).toBe(200);
    expect((await call("a", "POST", { kind: "tool", ref: "edpi-calculator" })).status).toBe(200); // idempotent
    await call("a", "POST", { kind: "map", ref: "mirage" });
    await call("a", "POST", { kind: "category", ref: "config" });
    const r = await call("a", "POST", { kind: "tool", ref: "vac-ban-checker" });
    expect(refs(r.favorites)).toEqual(["edpi-calculator", "vac-ban-checker"]);
    expect(refs(r.favorites, "map")).toEqual(["mirage"]);
    expect(refs(r.favorites, "category")).toEqual(["config"]);
    expect((await call("a", "POST", { kind: "tool", ref: "not-a-real-tool" })).status).toBe(400);
    expect((await call("a", "POST", { kind: "map", ref: "de_dust2" })).status).toBe(400);
    expect((await call("a", "POST", { kind: "user", ref: "x" })).status).toBe(400);
    expect((await call("a", "POST", { kind: "tool", ref: "edpi-calculator", userId: B.id })).status).toBe(400);
    const d = await call("a", "DELETE", { kind: "map", ref: "mirage" });
    expect(refs(d.favorites, "map")).toEqual([]);
  });

  it("reorders one kind and refuses an order that is not a permutation", async () => {
    await call("a", "POST", { kind: "tool", ref: "cs2-crosshair-generator" });
    const r = await call("a", "PUT", { kind: "tool", refs: ["cs2-crosshair-generator", "edpi-calculator", "vac-ban-checker"] });
    expect(r.status).toBe(200);
    expect(refs(r.favorites)).toEqual(["cs2-crosshair-generator", "edpi-calculator", "vac-ban-checker"]);
    expect(refs((await call("a", "GET")).favorites)).toEqual(["cs2-crosshair-generator", "edpi-calculator", "vac-ban-checker"]);
    expect((await call("a", "PUT", { kind: "tool", refs: ["edpi-calculator", "vac-ban-checker"] })).status).toBe(400);
    expect((await call("a", "PUT", { kind: "tool", refs: ["edpi-calculator", "edpi-calculator", "vac-ban-checker"] })).status).toBe(400);
  });

  it("isolates users: B cannot read, reorder or delete A's favorites", async () => {
    const before = refs((await call("a", "GET")).favorites);
    expect((await call("b", "GET")).favorites).toEqual([]);
    expect((await call("b", "PUT", { kind: "tool", refs: before })).status).toBe(400);
    await call("b", "DELETE", { kind: "tool", ref: "edpi-calculator" });
    await call("b", "DELETE", { all: true });
    expect(refs((await call("a", "GET")).favorites)).toEqual(before);
  });

  it("merges browser favorites idempotently, appending only new valid items", async () => {
    const local = [{ kind: "tool", ref: "vac-ban-checker" }, { kind: "tool", ref: "steamid-converter" }, { kind: "tool", ref: "nope-tool" }, { kind: "map", ref: "inferno" }, { kind: "tool", ref: "steamid-converter" }];
    const r1 = await call("a", "POST", { items: local });
    expect(r1.status).toBe(200);
    expect(r1.merged).toBe(2);
    expect(refs(r1.favorites)).toEqual(["cs2-crosshair-generator", "edpi-calculator", "vac-ban-checker", "steamid-converter"]);
    expect(refs(r1.favorites, "map")).toEqual(["inferno"]);
    const r2 = await call("a", "POST", { items: local });
    expect(r2.merged).toBe(0);
    expect(r2.favorites).toEqual(r1.favorites);
    expect(await mergeFavorites(A.id, [{ kind: "tool", ref: "steamid-converter" }])).toBe(0);
  });

  it("clears one kind or everything", async () => {
    const r = await call("a", "DELETE", { all: true, kind: "map" });
    expect(refs(r.favorites, "map")).toEqual([]);
    expect(refs(r.favorites).length).toBeGreaterThan(0);
    expect((await call("a", "DELETE", { all: true })).favorites).toEqual([]);
  });

  it("is included in the data export and counted only in aggregate", async () => {
    await call("a", "POST", { kind: "tool", ref: "edpi-calculator" });
    await call("b", "POST", { kind: "tool", ref: "edpi-calculator" });
    const exp = await exportUserData(A.id);
    expect(exp.favorites.map((f) => f.ref)).toEqual(["edpi-calculator"]);
    const counts = await favoriteCounts("tool");
    const edpi = counts.find((c) => c.ref === "edpi-calculator")!;
    expect(edpi.n).toBeGreaterThanOrEqual(2);
    expect(Object.keys(edpi).sort()).toEqual(["kind", "n", "ref"]); // no user ids
  });
});

describe("favorites helpers", () => {
  it("validates refs against real tools, maps and categories", () => {
    expect(isValidFavorite({ kind: "tool", ref: "edpi-calculator" })).toBe(true);
    expect(isValidFavorite({ kind: "map", ref: "mirage" })).toBe(true);
    expect(isValidFavorite({ kind: "category", ref: "steam" })).toBe(true);
    expect(isValidFavorite({ kind: "category", ref: "constructor" })).toBe(false);
    expect(isValidFavorite({ kind: "tool", ref: "../etc" })).toBe(false);
  });
  it("dedupes and sanitises localStorage data", () => {
    expect(dedupeFavorites([{ kind: "tool", ref: "a" }, { kind: "tool", ref: "a" }, { kind: "x", ref: "b" }, null, "junk", { kind: "map", ref: "<b>" }])).toEqual([{ kind: "tool", ref: "a" }]);
    expect(dedupeFavorites("nope")).toEqual([]);
  });
  it("moves within a kind and leaves other kinds alone", () => {
    const l = [{ kind: "tool" as const, ref: "a" }, { kind: "map" as const, ref: "m" }, { kind: "tool" as const, ref: "b" }];
    expect(moveFavorite(l, { kind: "tool", ref: "b" }, -1)).toEqual([{ kind: "tool", ref: "b" }, { kind: "map", ref: "m" }, { kind: "tool", ref: "a" }]);
    expect(moveFavorite(l, { kind: "tool", ref: "a" }, -1)).toBe(l);
  });
});
