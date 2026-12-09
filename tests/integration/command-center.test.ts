import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.51" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
const auth: { user: { id: string } | null } = { user: null };
vi.mock("@/lib/session", async (orig) => {
  const real = await orig<typeof import("@/lib/session")>();
  return { ...real, requireUser: async () => { if (!auth.user) throw new real.HttpError(401, "Sign in", "auth"); return { user: auth.user, session: {} }; } };
});

import type { User } from "@prisma/client";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { DEFAULT_SHORTCUTS, normalise, WIDGET_IDS } from "@/lib/command-center";
import * as route from "@/app/api/me/dashboard/route";

let A: User, B: User;
const req = (method: string, body?: unknown, origin = "http://localhost:3000") =>
  new NextRequest(new URL("/api/me/dashboard", "http://localhost:3000"), { method, headers: { origin, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: Promise.resolve({}) };
const base = { order: [], hidden: [], shortcuts: [], premierRating: null, faceitElo: null };

async function wipe() {
  const users = await db.user.findMany({ where: { steamId: { startsWith: "7656119800009300" } }, select: { id: true } });
  await db.dashboardLayout.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
}
beforeAll(async () => {
  await wipe();
  A = await db.user.create({ data: { steamId: "76561198000093001", personaName: "CC A" } });
  B = await db.user.create({ data: { steamId: "76561198000093002", personaName: "CC B" } });
});
afterAll(wipe);

describe("command center layout", () => {
  it("defaults to every widget and the default shortcuts", () => {
    const l = normalise(null);
    expect(l.order).toEqual(WIDGET_IDS);
    expect(l.shortcuts).toEqual(DEFAULT_SHORTCUTS);
  });

  it("requires sign-in and same origin", async () => {
    auth.user = null;
    expect((await route.GET(req("GET"), ctx)).status).toBe(401);
    auth.user = { id: A.id };
    expect((await route.PUT(req("PUT", base, "https://evil.example"), ctx)).status).toBe(403);
  });

  it("saves order, hidden widgets, shortcuts and self-entered ratings; drops unknown ids", async () => {
    auth.user = { id: A.id };
    const r = await route.PUT(req("PUT", { order: ["esports", "profile", "bogus"], hidden: ["inventory", "nope"], shortcuts: ["vault", "javascript:alert(1)"], premierRating: 18250, faceitElo: 2100 }), ctx);
    expect(r.status).toBe(200);
    const l = (await r.json()).layout;
    expect(l.order.slice(0, 2)).toEqual(["esports", "profile"]);
    expect(l.order).toHaveLength(WIDGET_IDS.length);
    expect(l.hidden).toEqual(["inventory"]);
    expect(l.shortcuts).toEqual(["vault"]);
    expect(l.premierRating).toBe(18250);
  });

  it("rejects implausible ratings and keeps users apart", async () => {
    auth.user = { id: A.id };
    expect((await route.PUT(req("PUT", { ...base, faceitElo: 99999 }), ctx)).status).toBe(400);
    auth.user = { id: B.id };
    const l = (await (await route.GET(req("GET"), ctx)).json()).layout;
    expect(l.premierRating).toBeNull();
    expect(l.hidden).toEqual([]);
  });
});
