import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The session cookie the route handlers see is whatever `jar.token` holds for the current request.
const jar = { token: "" as string };
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.93" }),
  cookies: async () => ({ get: (n: string) => (n === "cs2p_session" && jar.token ? { name: n, value: jar.token } : undefined), set: () => {}, delete: () => {} }),
}));

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { getForViewer, listPublic } from "@/lib/config-library/server";
import { deleteAccount, exportUserData } from "@/lib/account";
import { sitemapUrls } from "@/lib/sitemap";
import * as publishRoute from "@/app/api/configs/route";
import * as actionRoute from "@/app/api/configs/[slug]/route";
import * as downloadRoute from "@/app/api/configs/[slug]/download/route";
import * as modRoute from "@/app/api/admin/configs/[id]/route";
import * as reportModRoute from "@/app/api/admin/configs/reports/[id]/route";
import * as ogConfig from "@/app/og/config/[slug]/route";

// Synthetic accounts only (SteamID64s in an unused test range).
const N = 6;
const sid = (i: number) => `7656119800009${String(3100 + i)}`;
const token = (i: number) => `library-test-session-token-${String(i).padStart(4, "0")}-abcdef`;
const STAFF_SID = "76561198000093199";
const STAFF_TOKEN = "library-test-session-token-staff-abcdef";
const ORIGIN = "http://localhost:3000";
let U: User[] = [];
let staff: User;

async function cleanup() {
  const users = await db.user.findMany({ where: { steamId: { in: [...Array.from({ length: N }, (_, i) => sid(i)), STAFF_SID] } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.libraryConfig.deleteMany({ where: { OR: [{ userId: { in: ids } }, { title: { startsWith: "LIBT " } }] } });
  await db.libraryReport.deleteMany({ where: { userId: { in: ids } } });
  await db.savedConfig.deleteMany({ where: { userId: { in: ids } } });
  await db.rateLimit.deleteMany({ where: { OR: [...ids.map((id) => ({ key: { contains: id } })), { key: { startsWith: "lib:copy:" } }, { key: { startsWith: "lib:download:" } }] } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  await cleanup();
  const exp = new Date(Date.now() + 86400_000);
  U = [];
  for (let i = 0; i < N; i++) {
    const u = await db.user.create({ data: { steamId: sid(i), personaName: `lib-test-${i}` } });
    await db.session.create({ data: { tokenHash: sha256(token(i)), userId: u.id, expiresAt: exp } });
    U.push(u);
  }
  staff = await db.user.create({ data: { steamId: STAFF_SID, personaName: "lib-test-staff", role: "SUPPORT" } });
  await db.session.create({ data: { tokenHash: sha256(STAFF_TOKEN), userId: staff.id, expiresAt: exp } });
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });
beforeEach(() => { jar.token = ""; });

const as = (who: number | "staff" | null) => { jar.token = who === null ? "" : who === "staff" ? STAFF_TOKEN : token(who); };
const req = (url: string, method: string, body?: unknown, origin = ORIGIN) =>
  new NextRequest(new URL(url, ORIGIN), { method, headers: { origin, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = <P,>(p: P) => ({ params: Promise.resolve(p) });
let n = 0;
async function vault(owner: number, text: string) {
  return db.savedConfig.create({ data: { userId: U[owner].id, tool: "config-vault", name: `vault ${++n}`, data: { text } } });
}
async function publish(who: number, configId: string, extra: Record<string, unknown> = {}) {
  as(who);
  const r = await publishRoute.POST(req("/api/configs", "POST", { configId, title: `LIBT ${++n}`, type: "autoexec", ...extra }), ctx({}));
  return { status: r.status, body: await r.json() };
}
const act = async (who: number | null, slug: string, payload: unknown) => { as(who); const r = await actionRoute.POST(req(`/api/configs/${slug}`, "POST", payload), ctx({ slug })); return { status: r.status, body: await r.json() }; };
const LONG = "A tidy everyday autoexec with balanced sensitivity, clean binds and a quiet audio mix for ranked games.";

describe("publishing", () => {
  it("requires sign-in, same origin, and only publishes the caller's own vault configs", async () => {
    const c = await vault(0, "sensitivity 1.05\nzoom_sensitivity_ratio 1\n");
    as(null);
    expect((await publishRoute.POST(req("/api/configs", "POST", { configId: c.id, title: "LIBT x", type: "autoexec" }), ctx({}))).status).toBe(401);
    as(0);
    expect((await publishRoute.POST(req("/api/configs", "POST", { configId: c.id, title: "LIBT x", type: "autoexec" }, "https://evil.example"), ctx({}))).status).toBe(403);
    // Another user's vault entry looks exactly like a missing one.
    expect((await publish(1, c.id)).status).toBe(404);
    expect(await db.libraryConfig.count({ where: { sourceConfigId: c.id } })).toBe(0);
  });

  it("auto-approves a clean config and keeps a snapshot; unpublishing keeps the vault copy", async () => {
    const c = await vault(0, "sensitivity 1.11\nbind mwheeldown +jump\n");
    const r = await publish(0, c.id, { description: LONG });
    expect(r.status).toBe(201);
    expect(r.body.status).toBe("approved");
    const slug = r.body.slug as string;
    expect((await getForViewer(slug, null))?.title).toMatch(/^LIBT/);
    // A later vault edit does not change the published snapshot.
    await db.savedConfig.update({ where: { id: c.id }, data: { data: { text: "sensitivity 9" } } });
    expect((await getForViewer(slug, null))?.text).toBe("sensitivity 1.11\nbind mwheeldown +jump\n");
    // Only the owner can unpublish; anyone else gets 404.
    expect((await act(1, slug, { action: "unpublish" })).status).toBe(404);
    expect((await act(0, slug, { action: "unpublish" })).status).toBe(200);
    expect(await getForViewer(slug, null)).toBeNull();
    expect(await db.savedConfig.findUnique({ where: { id: c.id } })).not.toBeNull();
  });

  it("refuses blocked configs with 422 and stores nothing", async () => {
    const c = await vault(0, 'alias "+jt" "+jump;-attack"\nbind alt +jt\n');
    const r = await publish(0, c.id);
    expect(r.status).toBe(422);
    expect(r.body.findings.some((f: { code: string }) => f.code === "multi_action")).toBe(true);
    const c2 = await vault(0, "sv_cheats 1\nnoclip\n");
    expect((await publish(0, c2.id)).status).toBe(422);
    expect(await db.libraryConfig.count({ where: { sourceConfigId: { in: [c.id, c2.id] } } })).toBe(0);
  });

  it("queues flagged configs for review; they are invisible to everyone but owner and staff", async () => {
    const c = await vault(2, "foo_one 1\nfoo_two 2\nfoo_three 3\nfoo_four 4\n");
    const r = await publish(2, c.id);
    expect(r.status).toBe(201);
    expect(r.body.status).toBe("pending");
    const slug = r.body.slug as string;
    expect(await getForViewer(slug, null)).toBeNull();
    expect(await getForViewer(slug, { id: U[3].id })).toBeNull();
    expect((await getForViewer(slug, { id: U[2].id }))?.owner).toBe(true);
    expect((await getForViewer(slug, { id: staff.id, staff: true }))?.status).toBe("pending");
    expect((await listPublic({ q: "LIBT" })).items.some((i) => i.slug === slug)).toBe(false);
    // Unapproved configs cannot be rated, favourited, downloaded or rendered as a public card.
    expect((await act(3, slug, { action: "rate", stars: 5 })).status).toBe(404);
    expect((await downloadRoute.GET(req(`/api/configs/${slug}/download`, "GET"), ctx({ slug }))).status).toBe(404);
    expect((await ogConfig.GET(req(`/og/config/${slug}`, "GET"), ctx({ slug }))).status).toBe(404);
  });
});

describe("duplicates", () => {
  it("links to the original instead of publishing an exact or near copy", async () => {
    const orig = await vault(0, "cl_crosshair_length 4\ncl_crosshair_gap -1\ncl_crosshair_thickness 1\n");
    const o = await publish(0, orig.id, { type: "crosshair" });
    expect(o.body.status).toBe("approved");
    const exact = await vault(1, '// copied\ncl_crosshair_length "4.0"\ncl_crosshair_gap -1\ncl_crosshair_thickness 1');
    const d1 = await publish(1, exact.id, { type: "crosshair" });
    expect(d1.status).toBe(409);
    expect(d1.body.original.slug).toBe(o.body.slug);
    const near = await vault(1, "cl_crosshair_thickness 1\ncl_crosshair_length 4\ncl_crosshair_gap -1\ncl_crosshair_gap -1");
    const d2 = await publish(1, near.id, { type: "crosshair" });
    expect(d2.status).toBe(409);
    expect(d2.body.original.slug).toBe(o.body.slug);
    // The owner publishing it twice is told it is already theirs.
    expect((await publish(0, orig.id, { type: "crosshair" })).body.original.yours).toBe(true);
  });
  it("does not reveal a pending original from someone else", async () => {
    const c = await vault(2, "foo_alpha 1\nfoo_beta 2\nfoo_gamma 3\nfoo_delta 4\n");
    expect((await publish(2, c.id)).body.status).toBe("pending");
    const copy = await vault(3, "foo_alpha 1\nfoo_beta 2\nfoo_gamma 3\nfoo_delta 4\n");
    const d = await publish(3, copy.id);
    expect(d.status).toBe(409);
    expect(d.body.original).toMatchObject({ slug: null, title: null, pending: true, yours: false });
  });
});

describe("ratings, favourites, counters and reports", () => {
  let slug = "";
  beforeAll(async () => {
    const c = await vault(0, "volume 0.4\nsnd_voipvolume 0.6\n");
    slug = (await publish(0, c.id, { type: "audio", description: LONG })).body.slug;
  });

  it("one rating per user, changeable; owner cannot rate; average only from three ratings", async () => {
    expect((await act(0, slug, { action: "rate", stars: 5 })).status).toBe(403);
    expect((await act(null, slug, { action: "rate", stars: 5 })).status).toBe(401);
    let r = await act(1, slug, { action: "rate", stars: 2 });
    r = await act(1, slug, { action: "rate", stars: 4 }); // changes, not a second rating
    expect(r.body.rating).toMatchObject({ count: 1, average: null, enough: false, mine: 4 });
    await act(2, slug, { action: "rate", stars: 5 });
    r = await act(3, slug, { action: "rate", stars: 3 });
    expect(r.body.rating).toMatchObject({ count: 3, average: 4, enough: true });
    r = await act(3, slug, { action: "rate", stars: null });
    expect(r.body.rating).toMatchObject({ count: 2, average: null });
    expect(await db.libraryRating.count({ where: { config: { slug } } })).toBe(2);
    expect((await act(1, slug, { action: "rate", stars: 6 })).status).toBe(400);
  });

  it("favourites are idempotent and counted from rows", async () => {
    await act(1, slug, { action: "favorite", on: true });
    const r = await act(1, slug, { action: "favorite", on: true });
    expect(r.body.favoriteCount).toBe(1);
    expect((await act(1, slug, { action: "favorite", on: false })).body.favoriteCount).toBe(0);
  });

  it("copy and download count once per visitor per day", async () => {
    expect((await act(null, slug, { action: "copy" })).body.counted).toBe(true);
    expect((await act(null, slug, { action: "copy" })).body.counted).toBe(false);
    const d = await downloadRoute.GET(req(`/api/configs/${slug}/download`, "GET"), ctx({ slug }));
    expect(d.status).toBe(200);
    expect(d.headers.get("content-disposition")).toMatch(/attachment; filename=".+\.cfg"/);
    expect(await d.text()).toContain("snd_voipvolume");
    await downloadRoute.GET(req(`/api/configs/${slug}/download`, "GET"), ctx({ slug }));
    const row = await db.libraryConfig.findUniqueOrThrow({ where: { slug } });
    expect([row.copyCount, row.downloadCount]).toEqual([1, 1]);
  });

  it("users report abuse; staff resolve; removal needs a reason and hides the config", async () => {
    expect((await act(0, slug, { action: "report", reason: "spam" })).status).toBe(409); // own config
    expect((await act(4, slug, { action: "report", reason: "malicious", message: "binds look odd" })).status).toBe(201);
    expect((await act(4, slug, { action: "report", reason: "malicious" })).body.duplicate).toBe(true);
    const rep = await db.libraryReport.findFirstOrThrow({ where: { config: { slug }, userId: U[4].id } });
    const id = (await db.libraryConfig.findUniqueOrThrow({ where: { slug } })).id;

    as(1); // a normal user cannot moderate
    expect((await modRoute.POST(req(`/api/admin/configs/${id}`, "POST", { action: "remove", reason: "test removal" }), ctx({ id }))).status).toBe(403);
    as("staff");
    expect((await modRoute.POST(req(`/api/admin/configs/${id}`, "POST", { action: "remove" }), ctx({ id }))).status).toBe(400);
    expect((await modRoute.POST(req(`/api/admin/configs/${id}`, "POST", { action: "remove", reason: "Contains malicious binds" }), ctx({ id }))).status).toBe(200);
    expect(await getForViewer(slug, null)).toBeNull();
    expect((await db.libraryReport.findUniqueOrThrow({ where: { id: rep.id } })).status).toBe("resolved");
    expect((await reportModRoute.POST(req(`/api/admin/configs/reports/${rep.id}`, "POST", { action: "dismiss" }), ctx({ id: rep.id }))).status).toBe(409);
    expect(await db.auditLog.count({ where: { action: "library.remove", subjectId: id } })).toBe(1);
    // The owner sees the reason on their own page.
    expect((await getForViewer(slug, { id: U[0].id }))?.moderationReason).toBe("Contains malicious binds");
  });

  it("staff approve queued configs, but never into a public duplicate", async () => {
    const c = await vault(5, "bar_one 1\nbar_two 2\nbar_three 3\nbar_four 4\n");
    const p = await publish(5, c.id, { description: LONG });
    expect(p.body.status).toBe("pending");
    const id = (await db.libraryConfig.findUniqueOrThrow({ where: { slug: p.body.slug } })).id;
    as("staff");
    expect((await modRoute.POST(req(`/api/admin/configs/${id}`, "POST", { action: "approve" }), ctx({ id }))).status).toBe(200);
    expect((await getForViewer(p.body.slug, null))?.status).toBe("approved");
    const og = await ogConfig.GET(req(`/og/config/${p.body.slug}`, "GET"), ctx({ slug: p.body.slug }));
    expect(og.status).toBe(200);
    expect(og.headers.get("content-type")).toBe("image/png");
    expect(og.headers.get("cache-control")).toMatch(/^public, max-age=3600/);
    const png = new Uint8Array(await og.arrayBuffer());
    expect([...png.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);

    // Removed original, then an identical copy is published: re-approving the original would duplicate it.
    as("staff");
    expect((await modRoute.POST(req(`/api/admin/configs/${id}`, "POST", { action: "remove", reason: "temporary removal" }), ctx({ id }))).status).toBe(200);
    const copy = await vault(3, "bar_one 1\nbar_two 2\nbar_three 3\nbar_four 4\n");
    const cp = await publish(3, copy.id);
    const copyId = (await db.libraryConfig.findUniqueOrThrow({ where: { slug: cp.body.slug } })).id;
    as("staff");
    expect((await modRoute.POST(req(`/api/admin/configs/${copyId}`, "POST", { action: "approve" }), ctx({ id: copyId }))).status).toBe(200);
    expect((await modRoute.POST(req(`/api/admin/configs/${id}`, "POST", { action: "approve" }), ctx({ id }))).status).toBe(409);
  });
});

describe("indexing, sitemap, export and deletion", () => {
  it("lists only approved configs with a long description or a crosshair in the configs sitemap", async () => {
    const urls = (await sitemapUrls("configs")).map((u) => u.loc);
    const rows = await db.libraryConfig.findMany({ where: { title: { startsWith: "LIBT " } } });
    for (const r of rows) {
      const listed = urls.includes(`http://localhost:3000/configs/${r.slug}`);
      expect(listed, `${r.slug} ${r.status}`).toBe(r.status === "approved" && (r.description.length >= 80 || r.hasCrosshair));
    }
    expect(rows.some((r) => r.status === "approved" && r.hasCrosshair)).toBe(true);
  });

  it("exports and erases a user's library data, recounting other configs", async () => {
    const c = await vault(4, "viewmodel_fov 68\nviewmodel_offset_x 2.5\nviewmodel_offset_y 0\n");
    const mine = (await publish(4, c.id, { type: "viewmodel" })).body.slug as string;
    const other = await db.libraryConfig.findFirstOrThrow({ where: { userId: U[0].id, status: "approved" } });
    await act(4, other.slug, { action: "rate", stars: 4 });
    await act(4, other.slug, { action: "favorite", on: true });
    const before = await db.libraryConfig.findUniqueOrThrow({ where: { id: other.id } });

    const ex = await exportUserData(U[4].id);
    expect(ex.configLibrary.published.map((p) => p.slug)).toContain(mine);
    expect(ex.configLibrary.ratings).toHaveLength(1);

    await deleteAccount(U[4].id);
    expect(await db.libraryConfig.count({ where: { userId: U[4].id } })).toBe(0);
    expect(await db.libraryReport.count({ where: { userId: U[4].id } })).toBe(0);
    const after = await db.libraryConfig.findUniqueOrThrow({ where: { id: other.id } });
    expect(after.ratingCount).toBe(before.ratingCount - 1);
    expect(after.favoriteCount).toBe(before.favoriteCount - 1);
  });
});
