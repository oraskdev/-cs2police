import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.41" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
const auth: { user: { id: string } | null } = { user: null };
vi.mock("@/lib/session", async (orig) => {
  const real = await orig<typeof import("@/lib/session")>();
  return { ...real, requireUser: async () => { if (!auth.user) throw new real.HttpError(401, "Sign in", "auth"); return { user: auth.user, session: {} }; } };
});

import type { User } from "@prisma/client";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { compatibility, sharedConfig, VERSIONS_KEPT } from "@/lib/config-vault";
import * as importRoute from "@/app/api/saved-configs/import/route";
import * as idRoute from "@/app/api/saved-configs/[id]/route";
import * as actionRoute from "@/app/api/saved-configs/[id]/action/route";

const SID = (n: number) => `765611980000${String(92000 + n)}`;
let A: User, B: User;
const req = (url: string, method: string, body?: unknown, origin = "http://localhost:3000") =>
  new NextRequest(new URL(url, "http://localhost:3000"), { method, headers: { origin, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = <P,>(p: P) => ({ params: Promise.resolve(p) });

async function wipe() {
  const users = await db.user.findMany({ where: { steamId: { startsWith: "7656119800009200" } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.savedConfig.deleteMany({ where: { userId: { in: ids } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "saved-config:" } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}
async function create(text = "sensitivity 1.2\ncl_crosshairsize 2\n", name = "autoexec") {
  const r = await importRoute.POST(req("/api/saved-configs/import", "POST", { name, text }), ctx({}));
  expect(r.status).toBe(201);
  return (await r.json()).config as { id: string; version: number };
}

beforeAll(async () => {
  await wipe();
  A = await db.user.create({ data: { steamId: SID(1), personaName: "Vault A" } });
  B = await db.user.create({ data: { steamId: SID(2), personaName: "Vault B" } });
});
afterAll(wipe);

describe("config vault", () => {
  it("requires sign-in and same-origin", async () => {
    auth.user = null;
    expect((await importRoute.POST(req("/api/saved-configs/import", "POST", { name: "x", text: "a 1" }), ctx({}))).status).toBe(401);
    auth.user = { id: A.id };
    expect((await importRoute.POST(req("/api/saved-configs/import", "POST", { name: "x", text: "a 1" }, "https://evil.example"), ctx({}))).status).toBe(403);
  });

  it("rejects oversize and empty text", async () => {
    auth.user = { id: A.id };
    expect((await importRoute.POST(req("/api/saved-configs/import", "POST", { name: "big", text: "x".repeat(9000) }), ctx({}))).status).toBe(413);
    expect((await importRoute.POST(req("/api/saved-configs/import", "POST", { name: "e", text: "   " }), ctx({}))).status).toBe(400);
  });

  it("versions, compares and restores", async () => {
    auth.user = { id: A.id };
    const c = await create();
    const u = await idRoute.PATCH(req(`/api/saved-configs/${c.id}`, "PATCH", { text: "sensitivity 1.5\ncl_crosshairsize 2\nbind q noclip\n" }), ctx({ id: c.id }));
    expect(u.status).toBe(200);
    const full = (await u.json()).config;
    expect(full.version).toBe(2);
    expect(full.versions.map((v: { version: number }) => v.version)).toEqual([1]);

    const d = await (await idRoute.GET(req(`/api/saved-configs/${c.id}?a=1&b=2`, "GET"), ctx({ id: c.id }))).json();
    expect(d.diff.counts).toMatchObject({ changed: 1, added: 1 });

    const r = await (await actionRoute.POST(req(`/api/saved-configs/${c.id}/action`, "POST", { action: "restore", version: 1 }), ctx({ id: c.id }))).json();
    expect(r.config.version).toBe(3);
    expect(r.config.text).toBe("sensitivity 1.2\ncl_crosshairsize 2\n");
    expect(r.config.versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);
  });

  it("keeps only the newest versions", async () => {
    auth.user = { id: A.id };
    const c = await create("a 0");
    for (let i = 1; i <= VERSIONS_KEPT + 3; i++) await idRoute.PATCH(req(`/api/saved-configs/${c.id}`, "PATCH", { text: `a ${i}` }), ctx({ id: c.id }));
    expect(await db.configVersion.count({ where: { configId: c.id } })).toBe(VERSIONS_KEPT);
  });

  it("isolates owners", async () => {
    auth.user = { id: A.id };
    const c = await create();
    auth.user = { id: B.id };
    expect((await idRoute.GET(req(`/api/saved-configs/${c.id}`, "GET"), ctx({ id: c.id }))).status).toBe(404);
    expect((await idRoute.PATCH(req(`/api/saved-configs/${c.id}`, "PATCH", { text: "x 1" }), ctx({ id: c.id }))).status).toBe(404);
    expect((await actionRoute.POST(req(`/api/saved-configs/${c.id}/action`, "POST", { action: "share" }), ctx({ id: c.id }))).status).toBe(404);
    expect((await actionRoute.POST(req(`/api/saved-configs/${c.id}/action`, "POST", { action: "duplicate" }), ctx({ id: c.id }))).status).toBe(404);
    expect((await idRoute.DELETE(req(`/api/saved-configs/${c.id}`, "DELETE"), ctx({ id: c.id }))).status).toBe(404);
  });

  it("shares only when asked and revokes the link", async () => {
    auth.user = { id: A.id };
    const c = await create("cl_crosshairsize 3", "share me");
    const on = await (await actionRoute.POST(req(`/api/saved-configs/${c.id}/action`, "POST", { action: "share" }), ctx({ id: c.id }))).json();
    expect(on.config.shareId).toMatch(/^[A-Za-z0-9_-]{16}$/);
    const pub = await sharedConfig(on.config.shareId);
    expect(pub).toEqual({ name: "share me", text: "cl_crosshairsize 3", version: 1, updatedAt: expect.any(String) });
    expect(JSON.stringify(pub)).not.toContain(A.steamId);
    await actionRoute.POST(req(`/api/saved-configs/${c.id}/action`, "POST", { action: "unshare" }), ctx({ id: c.id }));
    expect(await sharedConfig(on.config.shareId)).toBeNull();
  });

  it("duplicates and exports as a text download", async () => {
    auth.user = { id: A.id };
    const c = await create("fps_max 400", "My cfg");
    const dup = await (await actionRoute.POST(req(`/api/saved-configs/${c.id}/action`, "POST", { action: "duplicate" }), ctx({ id: c.id }))).json();
    expect(dup.config.name).toBe("My cfg (copy)");
    const dl = await idRoute.GET(req(`/api/saved-configs/${c.id}?download=1`, "GET"), ctx({ id: c.id }));
    expect(dl.headers.get("content-disposition")).toBe('attachment; filename="My_cfg.cfg"');
    expect(await dl.text()).toBe("fps_max 400");
  });
});

describe("tool presets", () => {
  it("updates preset data as a new version but refuses text on presets and data on text configs", async () => {
    auth.user = { id: A.id };
    const { createSavedConfig } = await import("@/lib/account");
    const p = await createSavedConfig(A.id, { tool: "match-prep", name: "Match prep routine", data: { map: "nuke" } });
    const r = await idRoute.PATCH(req(`/api/saved-configs/${p.id}`, "PATCH", { data: { map: "mirage" } }), ctx({ id: p.id }));
    expect(r.status).toBe(200);
    expect((await r.json()).config.version).toBe(2);
    expect((await idRoute.PATCH(req(`/api/saved-configs/${p.id}`, "PATCH", { text: "x 1" }), ctx({ id: p.id }))).status).toBe(409);
    const c = await create("a 1");
    expect((await idRoute.PATCH(req(`/api/saved-configs/${c.id}`, "PATCH", { data: { a: 1 } }), ctx({ id: c.id }))).status).toBe(409);
  });
});

describe("compatibility review", () => {
  it("flags cheat-protected, server-side and unknown commands without executing anything", () => {
    const r = compatibility('sv_cheats 1\nsensitivity 2\nalias "x" "noclip"\nx\nthis_is_not_a_command 5\nbind mouse1 +attack // fire\n');
    expect(r.unknown).toContain("this_is_not_a_command");
    expect(r.unknown).not.toContain("x");
    expect(r.verified.some((v) => v.name === "sensitivity")).toBe(true);
    expect(r.binds).toBe(1);
    expect(r.aliases).toBe(1);
  });
});
