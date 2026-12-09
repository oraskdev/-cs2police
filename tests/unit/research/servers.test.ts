import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { MAX_RESULTS, applyQuery, buildFilter, connectUrl, normaliseQuery, parseServerList, sortServers } from "@/tools/research/servers.logic";
import { clearServerCache, listServers } from "@/lib/steam/servers";

const FIXTURE = JSON.parse(readFileSync(path.resolve(__dirname, "../../fixtures/research/getserverlist.json"), "utf8"));

describe("filter string", () => {
  it("always restricts to CS2 dedicated servers", () => {
    expect(buildFilter({})).toBe("\\appid\\730\\dedicated\\1");
  });
  it("adds Valve master-server clauses for each option", () => {
    expect(buildFilter({ map: "de_mirage", name: "retake", notFull: true, notEmpty: true, secure: true }))
      .toBe("\\appid\\730\\dedicated\\1\\secure\\1\\full\\1\\empty\\1\\map\\de_mirage\\name_match\\*retake*");
  });
  it("strips anything that could inject extra clauses", () => {
    const q = normaliseQuery({ map: "de_dust2\\appid\\440", name: "a\\b*c\u0000d", region: "3", notFull: "1", notEmpty: "0", secure: "yes" });
    expect(q.map).toBeUndefined(); // not a valid map name after cleaning
    expect(q.name).toBe("abcd");
    expect(q).toMatchObject({ region: 3, notFull: true });
    expect(q.notEmpty).toBeUndefined();
    expect(q.secure).toBeUndefined();
    expect(buildFilter(q)).not.toMatch(/440/);
    expect(normaliseQuery({ map: "DE_Mirage " }).map).toBe("de_mirage");
    expect(normaliseQuery({ region: "42" }).region).toBeUndefined();
    expect(normaliseQuery({ region: "" }).region).toBeUndefined();
    expect(normaliseQuery({ region: "0" }).region).toBe(0);
  });
});

describe("GetServerList parser", () => {
  const list = parseServerList(FIXTURE);
  it("keeps valid CS2 entries and drops broken or foreign ones", () => {
    expect(list.map((s) => s.addr)).toEqual(["192.0.2.10:27015", "192.0.2.11:27020", "198.51.100.7:27015", "203.0.113.5:27015"]);
  });
  it("uses the game port, not the query port", () => {
    const surf = list.find((s) => s.name === "Surf Beginner")!;
    expect(surf).toMatchObject({ ip: "192.0.2.11", port: 27020, players: 3, maxPlayers: 32, bots: 2, region: 255, secure: false, map: "surf_utopia", tags: ["surf"] });
  });
  it("tolerates missing or malformed payloads", () => {
    expect(parseServerList(null)).toEqual([]);
    expect(parseServerList({ response: {} })).toEqual([]);
    expect(parseServerList({ response: { servers: "x" } })).toEqual([]);
  });
  it("applies region filter and the 100-result cap", () => {
    expect(applyQuery(list, { region: 3 }).map((s) => s.name)).toEqual(["Test Retakes #1 | 128 tick", "Port from addr"]);
    const many = Array.from({ length: 250 }, (_, i) => ({ ...list[0], addr: `192.0.2.1:${27000 + i}` }));
    expect(applyQuery(many, {}).length).toBe(MAX_RESULTS);
  });
  it("sorts by players and map", () => {
    expect(sortServers(list, "players", "desc").map((s) => s.players)).toEqual([20, 9, 3, 0]);
    expect(sortServers(list, "map", "asc").map((s) => s.map)).toEqual(["de_inferno", "de_mirage", "de_mirage", "surf_utopia"]);
  });
  it("builds the official steam://connect link only from validated addresses", () => {
    expect(connectUrl(list[0])).toBe("steam://connect/192.0.2.10:27015");
    expect(connectUrl({ ip: "javascript:alert(1)", port: 1 })).toBeNull();
    expect(connectUrl({ ip: "192.0.2.1", port: 70000 })).toBeNull();
  });
});

describe("server list service", () => {
  const saved = process.env.STEAM_API_KEY;
  beforeEach(() => clearServerCache());
  afterEach(() => { if (saved === undefined) delete process.env.STEAM_API_KEY; else process.env.STEAM_API_KEY = saved; });

  it("reports an honest unavailable state without a key", async () => {
    delete process.env.STEAM_API_KEY;
    expect(await listServers({})).toEqual({ available: false, reason: "no_api_key" });
  });

  it("calls the official endpoint once per query and caches for 60 s", async () => {
    process.env.STEAM_API_KEY = "test-key-not-real";
    const calls: string[] = [];
    const fake = (async (_p: string, url: string) => { calls.push(url); return new Response(JSON.stringify(FIXTURE), { status: 200 }); }) as never;
    const a = await listServers({ map: "de_mirage" }, fake);
    const b = await listServers({ map: "de_mirage" }, fake);
    expect(calls.length).toBe(1);
    const u = new URL(calls[0]);
    expect(u.origin + u.pathname).toBe("https://api.steampowered.com/IGameServersService/GetServerList/v1/");
    expect(u.searchParams.get("filter")).toBe("\\appid\\730\\dedicated\\1\\map\\de_mirage");
    expect(a.available && a.cached).toBe(false);
    expect(b.available && b.cached).toBe(true);
    await listServers({ map: "de_nuke" }, fake);
    expect(calls.length).toBe(2);
  });

  it("maps provider failures to an unavailable state", async () => {
    process.env.STEAM_API_KEY = "test-key-not-real";
    const fail = (async () => { throw new Error("boom"); }) as never;
    expect(await listServers({}, fail)).toEqual({ available: false, reason: "provider_error" });
    const forbidden = (async () => new Response("no", { status: 403 })) as never;
    expect(await listServers({ name: "x" }, forbidden)).toEqual({ available: false, reason: "provider_error" });
  });
});
