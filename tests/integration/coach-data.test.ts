import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.42" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));

import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { askCoach, loadCoachData } from "@/lib/coach";
import { invalidateSettings } from "@/lib/settings";
import { clearLeetifyCache } from "@/lib/leetify";
import { analyzeDemo, type RawDemo } from "@/lib/demo/analyze";

/** Coach grounded in every data source, with both AI providers and Leetify mocked at fetch level. */
const SID = (n: number) => `765611980000${String(94000 + n)}`;
const FIXTURE_PLAYER5 = "76561190000000005"; // the uploader alias in the anonymised fixture
let U: User, V: User;
const calls: { url: string; body: string }[] = [];
let leetifyPublic = true;

function fakeFetch(url: string, init?: RequestInit): Promise<Response> {
  calls.push({ url: String(url), body: String(init?.body ?? "") });
  if (String(url).includes("leetify")) {
    const sid = new URL(String(url)).searchParams.get("steam64_id");
    return Promise.resolve(new Response(JSON.stringify({
      privacy_mode: leetifyPublic ? "public" : "private", steam64_id: sid, name: "SecretLeetifyName", winrate: 0.55, total_matches: 420,
      rating: { aim: 70.1, positioning: 44.4, utility: 33.3 }, ranks: { premier: 16000, faceit: 7 },
      stats: { reaction_time_ms: 480, preaim: 8.2, accuracy_head: 0.2, spray_accuracy: 0.4, counter_strafing_good_shots_ratio: 0.8 },
      recent_teammates: [{ steam64_id: "76561198000099999", name: "TeammateName" }],
      recent_matches: [{ finished_at: "2026-12-05T20:00:00Z", data_source: "matchmaking", outcome: "loss", map_name: "de_nuke", score: [9, 13] }],
    }), { status: 200 }));
  }
  if (String(url).includes("anthropic")) return Promise.resolve(new Response(JSON.stringify({ content: [{ type: "text", text: "Based on your 1 analysed demo, practise trading: /cs2-gameplay-review" }], usage: { input_tokens: 2000, output_tokens: 300 }, stop_reason: "end_turn" }), { status: 200 }));
  return Promise.reject(new Error("unexpected url " + url));
}

async function wipe() {
  const users = await db.user.findMany({ where: { steamId: { in: [SID(1), SID(2)] } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.demoAnalysis.deleteMany({ where: { userId: { in: ids } } });
  await db.matchRecord.deleteMany({ where: { userId: { in: ids } } });
  await db.trainingResult.deleteMany({ where: { userId: { in: ids } } });
  await db.coachMessage.deleteMany({ where: { userId: { in: ids } } });
  await db.coachCache.deleteMany({});
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  await wipe();
  U = await db.user.create({ data: { steamId: SID(1), personaName: "Coach Data Persona", email: "coach-data@example.test" } });
  V = await db.user.create({ data: { steamId: SID(2), personaName: "Coach Data Other" } });
  const raw = JSON.parse(readFileSync(path.join(__dirname, "../fixtures/demo/valve-mirage-raw.json"), "utf8")) as RawDemo;
  const result = analyzeDemo(raw, FIXTURE_PLAYER5); // as stored when this user uploaded the demo
  await db.demoAnalysis.create({ data: { userId: U.id, status: "done", fileName: "secret-file-name.dem", sizeBytes: 1, map: result.map, rounds: result.rounds, ownFound: true, result: result as never } });
  await db.matchRecord.create({ data: { userId: U.id, playedAt: new Date(), map: "nuke", result: "loss", roundsWon: 9, roundsLost: 13, kills: 15, deaths: 18, assists: 2, notes: "my private note", mistakes: ["no_trade"] } });
  await db.trainingResult.createMany({ data: [{ userId: U.id, kind: "reaction", score: 240, durationMs: 20_000 }, { userId: U.id, kind: "reaction", score: 225, durationMs: 20_000 }] });
  process.env.ANTHROPIC_API_KEY = "test-anthropic";
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  for (const [k, v] of [["flag.coach", true], ["coach.per_user_daily", 50], ["coach.daily_budget_cents", 300], ["flag.leetify", true]] as const) await db.setting.upsert({ where: { key: k }, create: { key: k, value: v }, update: { value: v } });
  invalidateSettings();
});
afterAll(async () => {
  await wipe();
  for (const k of ["flag.coach", "coach.per_user_daily", "coach.daily_budget_cents", "flag.leetify"]) await db.setting.deleteMany({ where: { key: k } });
  invalidateSettings();
  delete process.env.ANTHROPIC_API_KEY;
  vi.unstubAllGlobals();
  clearLeetifyCache();
});
beforeEach(async () => { calls.length = 0; leetifyPublic = true; clearLeetifyCache(); await db.coachCache.deleteMany({}); });

const sentToAi = () => calls.find((c) => c.url.includes("anthropic"))!.body;

describe("AI coach grounded in real player data", () => {
  it("sends matches, demo stats, training bests and public Leetify aggregates, and no personal data", async () => {
    const r = await askCoach(U, "performance_review", "");
    expect(r.sources).toEqual({ matches: 1, demos: 1, training: 2, leetify: true });
    const sent = sentToAi();
    expect(sent).toContain("Matches recorded: 1");
    expect(sent).toContain("Demos analysed: 1 (13 rounds)");
    expect(sent).toContain("Reaction time: 2 sessions, personal best 225");
    expect(sent).toContain("Ratings: aim 70.1, positioning 44.4, utility 33.3");
    expect(sent).toContain("claude-sonnet-5-5"); // reviews use the larger model
    // Only Leetify ever sees the SteamID; the AI provider never does.
    expect(calls.find((c) => c.url.includes("leetify"))!.url).toContain(U.steamId);
    for (const secret of [U.steamId, "Coach Data Persona", "coach-data@example.test", "SecretLeetifyName", "TeammateName", "76561198000099999", "my private note", "secret-file-name", "Player 5", "Player 9"]) expect(sent).not.toContain(secret);
    expect(sent).not.toMatch(/7656119\d{10}/);
  });

  it("uses Leetify only when the profile is public", async () => {
    leetifyPublic = false;
    const d = await loadCoachData(U.id);
    expect(d.leetify).toBeNull();
    const r = await askCoach(U, "question", "How do I improve my trades on Nuke?");
    expect(r.sources.leetify).toBe(false);
    expect(sentToAi()).toContain("Not available (no public Leetify profile");
    expect(sentToAi()).toContain("claude-haiku-5-5"); // short Q&A uses the economical model
  });

  it("builds map-specific plans only for maps with data, and validates the map", async () => {
    await askCoach(U, "map_plan", "", { map: "mirage" }); // the demo is on Mirage
    expect(sentToAi()).toContain("MAP: Mirage");
    const e = await askCoach(U, "map_plan", "", { map: "anubis" }).catch((x: unknown) => x);
    expect((e as HttpError).code).toBe("not_enough_data");
    const e2 = await askCoach(U, "map_plan", "", { map: "not-a-map" }).catch((x: unknown) => x);
    expect((e2 as HttpError).status).toBe(400);
    const h = await db.coachMessage.findFirst({ where: { userId: U.id, question: "map_plan:mirage" } });
    expect(h).not.toBeNull();
  });

  it("allows a review from one parsed demo, but not from nothing", async () => {
    const r = await askCoach(U, "weekly_review", "");
    expect(r.answer).toContain("/cs2-gameplay-review");
    expect(sentToAi()).toContain("WEEKLY CHANGE");
    const e = await askCoach(V, "performance_review", "").catch((x: unknown) => x);
    expect((e as HttpError).code).toBe("not_enough_data");
  });
});
