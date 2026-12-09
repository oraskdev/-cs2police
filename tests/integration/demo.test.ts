import { mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.41" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
const auth: { user: { id: string; steamId: string } | null } = { user: null };
vi.mock("@/lib/session", async (orig) => {
  const real = await orig<typeof import("@/lib/session")>();
  return { ...real, requireUser: async () => { if (!auth.user) throw new real.HttpError(401, "Sign in", "auth"); return { user: auth.user, session: {} }; } };
});
/** The native parser itself is exercised in tests/unit/demo; here it returns the anonymised real-demo fixture. */
const parser: { mode: "fixture" | "damaged" | "crash"; calls: string[] } = { mode: "fixture", calls: [] };
vi.mock("@/lib/demo/runner", async (orig) => {
  const real = await orig<typeof import("@/lib/demo/runner")>();
  const { DemoError } = await import("@/lib/demo/validate");
  return {
    ...real,
    runParser: async (file: string) => {
      parser.calls.push(file);
      if (parser.mode === "damaged") throw new DemoError("damaged", "The demo file seems damaged or incomplete.");
      if (parser.mode === "crash") throw new Error("unexpected internal failure");
      return { raw: JSON.parse(readFileSync(path.join(__dirname, "../fixtures/demo/valve-mirage-raw.json"), "utf8")), ms: 42, peakMb: 30 };
    },
  };
});

import type { User } from "@prisma/client";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { invalidateSettings } from "@/lib/settings";
import { canTransition, cleanupDemos, processDemo, transition } from "@/lib/demo/service";
import { exportUserData, deleteAccount } from "@/lib/account";
import { handlers } from "@/lib/jobs/handlers";
import { DEFAULT_SCHEDULES } from "@/lib/jobs/queue";
import * as listRoute from "@/app/api/me/demos/route";
import * as uploadRoute from "@/app/api/me/demos/upload/route";
import * as oneRoute from "@/app/api/me/demos/[id]/route";
import * as mrRoute from "@/app/api/me/demos/[id]/match-record/route";

const SID = (n: number) => `765611980000${String(93000 + n)}`;
// In the fixture the uploader alias "Player 5" has this synthetic SteamID.
const FIXTURE_PLAYER5 = "76561190000000005";
let A: User, B: User;
let tmp = "";

const DEMO = () => Buffer.concat([Buffer.from("PBDEMS2\0"), Buffer.alloc(4096, 1)]);
const ctx = <P,>(p: P) => ({ params: Promise.resolve(p) });
const req = (url: string, method: string, opts: { body?: BodyInit; json?: unknown; origin?: string; headers?: Record<string, string> } = {}) =>
  new NextRequest(new URL(url, "http://localhost:3000"), {
    method,
    headers: { origin: opts.origin ?? "http://localhost:3000", ...(opts.json !== undefined ? { "content-type": "application/json" } : {}), ...(opts.headers ?? {}) },
    body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body,
  });
const upload = (data: Buffer, headers: Record<string, string> = {}, origin?: string) =>
  uploadRoute.POST(req("/api/me/demos/upload", "POST", { body: new Uint8Array(data), origin, headers: { "content-type": "application/octet-stream", "content-length": String(data.length), "x-file-name": encodeURIComponent("my match.dem"), "x-file-modified": String(Date.UTC(2026, 11, 1, 18)), ...headers } }), ctx({}));

async function setSetting(key: string, value: unknown) {
  await db.setting.upsert({ where: { key }, create: { key, value: value as object }, update: { value: value as object } });
  invalidateSettings();
}
async function wipe() {
  const users = await db.user.findMany({ where: { steamId: { in: [SID(1), SID(2), FIXTURE_PLAYER5] } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.demoAnalysis.deleteMany({ where: { userId: { in: ids } } });
  await db.matchRecord.deleteMany({ where: { userId: { in: ids } } });
  await db.job.deleteMany({ where: { type: "demo.parse" } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "demo-upload:" } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), "demo-int-"));
  process.env.DEMO_TMP_DIR = tmp;
  await wipe();
  A = await db.user.create({ data: { steamId: FIXTURE_PLAYER5, personaName: "Demo Uploader A" } });
  B = await db.user.create({ data: { steamId: SID(2), personaName: "Demo Other B" } });
});
afterAll(async () => {
  await wipe();
  for (const k of ["flag.demo_analysis", "demo.daily_cap", "demo.max_upload_mb"]) await db.setting.deleteMany({ where: { key: k } });
  invalidateSettings();
  rmSync(tmp, { recursive: true, force: true });
  delete process.env.DEMO_TMP_DIR;
});
beforeEach(async () => {
  auth.user = { id: A.id, steamId: A.steamId };
  parser.mode = "fixture"; parser.calls = [];
  for (const f of readdirSync(tmp)) rmSync(path.join(tmp, f), { force: true }); // rows are wiped below, so their temp files go too
  await db.demoAnalysis.deleteMany({ where: { userId: { in: [A.id, B.id] } } });
  await db.matchRecord.deleteMany({ where: { userId: { in: [A.id, B.id] } } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "demo-upload:" } } });
  await setSetting("flag.demo_analysis", true); await setSetting("demo.daily_cap", 5); await setSetting("demo.max_upload_mb", 300);
});

const jobFor = async (id: string) => db.job.findFirst({ where: { type: "demo.parse", payload: { path: ["id"], equals: id } } });

describe("demo upload", () => {
  it("requires sign-in and a same-origin request", async () => {
    auth.user = null;
    expect((await upload(DEMO())).status).toBe(401);
    auth.user = { id: A.id, steamId: A.steamId };
    expect((await upload(DEMO(), {}, "https://evil.example")).status).toBe(403);
    expect(await db.demoAnalysis.count({ where: { userId: A.id } })).toBe(0);
  });

  it("accepts a CS2 demo, stores it only as a temp file, and queues one parse job", async () => {
    const res = await upload(DEMO());
    expect(res.status).toBe(202);
    const { demo } = (await res.json()) as { demo: { id: string; status: string; fileName: string } };
    expect(demo).toMatchObject({ status: "queued", fileName: "my match.dem" });
    const row = await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } });
    expect(row.tmpPath && existsSync(row.tmpPath)).toBe(true);
    expect(path.dirname(row.tmpPath!)).toBe(path.resolve(tmp));
    expect(row.fileModifiedAt?.toISOString()).toBe("2026-12-01T18:00:00.000Z");
    const job = await jobFor(demo.id);
    expect(job).toMatchObject({ status: "QUEUED", maxAttempts: 1 });
  });

  it("rejects wrong files by magic bytes, oversize uploads before reading, and leaves no files behind", async () => {
    const before = readdirSync(tmp).length;
    const bad = await upload(Buffer.from("MZ\u0090\u0000 this is an exe renamed to .dem"));
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: string }).error).toMatch(/not a CS2 demo/);
    const csgo = await upload(Buffer.concat([Buffer.from("HL2DEMO\0"), Buffer.alloc(100)]));
    expect(((await csgo.json()) as { error: string }).error).toMatch(/CS:GO/);
    await setSetting("demo.max_upload_mb", 1);
    const big = await upload(DEMO(), { "content-length": String(5_000_000) });
    expect(big.status).toBe(413);
    // A body larger than declared is still cut off while streaming.
    const sneaky = await upload(Buffer.concat([DEMO(), Buffer.alloc(1_100_000)]), { "content-length": "100" });
    expect(sneaky.status).toBe(413);
    expect(readdirSync(tmp).length).toBe(before);
    expect(await db.demoAnalysis.count({ where: { userId: A.id } })).toBe(0);
  });

  it("enforces the daily cap, the pending limit and the kill switch", async () => {
    await setSetting("demo.daily_cap", 1);
    expect((await upload(DEMO())).status).toBe(202);
    const second = await upload(DEMO());
    expect(second.status).toBe(429);
    expect(((await second.json()) as { error: string }).error).toMatch(/last 24 hours/);
    await setSetting("demo.daily_cap", 10);
    expect((await upload(DEMO())).status).toBe(202);
    const third = await upload(DEMO()); // two still queued
    expect(((await third.json()) as { error: string }).error).toMatch(/wait until your current demo/);
    await setSetting("flag.demo_analysis", false);
    auth.user = { id: B.id, steamId: B.steamId };
    expect((await upload(DEMO())).status).toBe(503);
  });

  it("accepts gzip-compressed demos", async () => {
    const res = await upload(gzipSync(DEMO()));
    expect(res.status).toBe(202);
    const { demo } = (await res.json()) as { demo: { id: string } };
    expect((await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } })).compression).toBe("gzip");
    await processDemo(demo.id);
    const row = await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } });
    expect(row.status).toBe("done");
    expect(parser.calls[0]).toMatch(/\.dem$/); // the decompressed copy was parsed
    expect(readdirSync(tmp).filter((f) => f.endsWith(".dem") || f.endsWith(".upload"))).toHaveLength(0);
  });
});

describe("parse job state machine", () => {
  it("only allows queued → parsing → done|failed", () => {
    expect(canTransition("queued", "parsing")).toBe(true);
    expect(canTransition("queued", "failed")).toBe(true);
    expect(canTransition("parsing", "done")).toBe(true);
    expect(canTransition("parsing", "failed")).toBe(true);
    expect(canTransition("queued", "done")).toBe(false);
    expect(canTransition("done", "parsing")).toBe(false);
    expect(canTransition("failed", "queued")).toBe(false);
    expect(canTransition("bogus", "done")).toBe(false);
  });

  it("parses, stores only derived results, deletes the temp file, and does not run twice", async () => {
    const { demo } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    const tmpPath = (await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } })).tmpPath!;
    const out = await handlers["demo.parse"]({ id: demo.id }, {} as never);
    expect(out).toMatchObject({ ok: true, rounds: 13 });
    const row = await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } });
    expect(row).toMatchObject({ status: "done", progress: 100, map: "de_mirage", rounds: 13, scoreOwn: 0, scoreOpp: 13, ownFound: true, tmpPath: null, error: null });
    expect(existsSync(tmpPath)).toBe(false);
    expect(JSON.stringify(row.result)).not.toMatch(/7656119\d{10}/);
    expect(await processDemo(demo.id)).toEqual({ skipped: "done" });
    expect(parser.calls).toHaveLength(1);
    expect(await transition(demo.id, "queued", "parsing")).toBe(false);
  });

  it("fails with a readable reason for a damaged demo, and with a generic one (logged) for internal errors", async () => {
    parser.mode = "damaged";
    const { demo } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    expect(await processDemo(demo.id)).toEqual({ failed: "damaged" });
    const row = await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } });
    expect(row).toMatchObject({ status: "failed", tmpPath: null });
    expect(row.error).toMatch(/damaged or incomplete/);
    parser.mode = "crash";
    const { demo: d2 } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    expect(await processDemo(d2.id)).toEqual({ failed: "internal" });
    const r2 = await db.demoAnalysis.findUniqueOrThrow({ where: { id: d2.id } });
    expect(r2.error).toMatch(/Something went wrong/);
    expect(r2.error).not.toMatch(/unexpected internal/);
    expect(readdirSync(tmp).filter((f) => f.endsWith(".upload") || f.endsWith(".dem"))).toHaveLength(0);
  });

  it("fails when the temp file is gone (server restart) or the feature was switched off", async () => {
    const { demo } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    rmSync((await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } })).tmpPath!);
    await processDemo(demo.id);
    expect((await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } })).error).toMatch(/no longer on the server/);
    const { demo: d2 } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    await setSetting("flag.demo_analysis", false);
    await processDemo(d2.id);
    expect((await db.demoAnalysis.findUniqueOrThrow({ where: { id: d2.id } })).status).toBe("failed");
    expect(parser.calls).toHaveLength(0);
  });

  it("cleanup fails stuck analyses and removes orphaned temp files; the job is scheduled", async () => {
    const { demo } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    const row = await db.demoAnalysis.update({ where: { id: demo.id }, data: { createdAt: new Date(Date.now() - 2 * 3600_000) } });
    const r = await cleanupDemos();
    expect(r.staleFailed).toBe(1);
    expect(existsSync(row.tmpPath!)).toBe(false);
    expect((await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } })).status).toBe("failed");
    expect(DEFAULT_SCHEDULES.map((s) => s.type)).toContain("demo.cleanup");
    expect(typeof handlers["demo.cleanup"]).toBe("function");
  });
});

describe("private results, deletion and After Match Review link", () => {
  async function doneDemo(): Promise<string> {
    const { demo } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    await processDemo(demo.id);
    return demo.id;
  }

  it("lets only the owner read or delete an analysis (others get 404)", async () => {
    const id = await doneDemo();
    const mine = (await (await oneRoute.GET(req(`/api/me/demos/${id}`, "GET"), ctx({ id }))).json()) as { status: string; result: { players: { isYou: boolean; name: string }[] } };
    expect(mine.status).toBe("done");
    expect(mine.result.players.find((p) => p.isYou)?.name).toBe("Player 5");
    auth.user = { id: B.id, steamId: B.steamId };
    expect((await oneRoute.GET(req(`/api/me/demos/${id}`, "GET"), ctx({ id }))).status).toBe(404);
    expect((await oneRoute.DELETE(req(`/api/me/demos/${id}`, "DELETE"), ctx({ id }))).status).toBe(404);
    expect((await mrRoute.POST(req(`/api/me/demos/${id}/match-record`, "POST", { json: {} }), ctx({ id }))).status).toBe(404);
    const bList = (await (await listRoute.GET(req("/api/me/demos", "GET"), ctx({}))).json()) as { demos: unknown[] };
    expect(bList.demos).toHaveLength(0);
    await listRoute.DELETE(req("/api/me/demos", "DELETE"), ctx({}));
    expect(await db.demoAnalysis.count({ where: { id } })).toBe(1);
    auth.user = { id: A.id, steamId: A.steamId };
    expect((await oneRoute.DELETE(req(`/api/me/demos/${id}`, "DELETE", { origin: "https://evil.example" }), ctx({ id }))).status).toBe(403);
    expect((await oneRoute.DELETE(req(`/api/me/demos/${id}`, "DELETE"), ctx({ id }))).status).toBe(200);
    expect(await db.demoAnalysis.count({ where: { id } })).toBe(0);
  });

  it("creates one After Match Review record from the uploader's own line", async () => {
    const id = await doneDemo();
    const res = await mrRoute.POST(req(`/api/me/demos/${id}/match-record`, "POST", { json: { mode: "competitive" } }), ctx({ id }));
    expect(res.status).toBe(201);
    const { matchRecordId } = (await res.json()) as { matchRecordId: string };
    const m = await db.matchRecord.findUniqueOrThrow({ where: { id: matchRecordId } });
    expect(m).toMatchObject({ userId: A.id, map: "mirage", mode: "competitive", result: "loss", roundsWon: 0, roundsLost: 13, kills: 4, deaths: 13, kastRounds: 3, source: "demo" });
    expect(m.playedAt.toISOString()).toBe("2026-12-01T18:00:00.000Z");
    expect((await mrRoute.POST(req(`/api/me/demos/${id}/match-record`, "POST", { json: {} }), ctx({ id }))).status).toBe(409);
    const view = (await (await oneRoute.GET(req(`/api/me/demos/${id}`, "GET"), ctx({ id }))).json()) as { matchRecordId: string; matchRecordExists: boolean };
    expect(view).toMatchObject({ matchRecordId, matchRecordExists: true });
  });

  it("refuses a match record when the uploader is not in the demo", async () => {
    auth.user = { id: B.id, steamId: B.steamId };
    const { demo } = (await (await upload(DEMO())).json()) as { demo: { id: string } };
    await processDemo(demo.id);
    const row = await db.demoAnalysis.findUniqueOrThrow({ where: { id: demo.id } });
    expect(row.ownFound).toBe(false);
    const res = await mrRoute.POST(req(`/api/me/demos/${demo.id}/match-record`, "POST", { json: {} }), ctx({ id: demo.id }));
    expect(res.status).toBe(400);
  });

  it("is included in the account export and removed by account deletion", async () => {
    await doneDemo();
    const exp = (await exportUserData(A.id)) as unknown as { demoAnalyses: { map: string; result: unknown }[] };
    expect(exp.demoAnalyses).toHaveLength(1);
    expect(exp.demoAnalyses[0].map).toBe("de_mirage");
    await deleteAccount(A.id);
    expect(await db.demoAnalysis.count({ where: { userId: A.id } })).toBe(0);
  });
});
