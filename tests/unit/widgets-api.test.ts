import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { ALL_TOOLS, getTool } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";
import { EMBEDDABLE, EMBEDDABLE_TOOLS, embedHeight, isEmbeddable } from "@/tools/embeddable";
import { WIDGET_ID_RE, attributionUrl, embedPath, iframeSnippet, normalizeDomain, refHostOf, scriptSnippet } from "@/lib/widget-snippets";
import { ApiError, ATTRIBUTION, withAttribution } from "@/lib/api-v1/core";
import { cm360Endpoint, commandEndpoint, commandsEndpoint, edpiEndpoint, sensitivityConvertEndpoint, sensitivityGamesEndpoint, steamIdEndpoint } from "@/lib/api-v1/endpoints";
import { cm360, convertSens, edpi, GAMES } from "@/tools/sens/sens.logic";
import { allFormats } from "@/lib/steam/ids";
import { COMMANDS } from "@/content/commands";
import { publicId } from "@/lib/crypto";

const q = (s: string) => new URLSearchParams(s);
function fail(fn: () => unknown): ApiError {
  try { fn(); } catch (e) { if (e instanceof ApiError) return e; throw e; }
  throw new Error("expected an ApiError");
}

describe("embeddable tool list", () => {
  it("contains only live tools that have a component and run entirely in the browser", () => {
    expect(new Set(EMBEDDABLE).size).toBe(EMBEDDABLE.length);
    for (const slug of EMBEDDABLE) {
      const t = getTool(slug);
      expect(t, slug).toBeDefined();
      expect(t!.status, slug).toBe("live");
      expect(t!.module, slug).toBeUndefined();
      expect(TOOL_COMPONENTS[slug], slug).toBeDefined();
      // No server data source of any kind: Steam Web API, FACEIT, sign-in or background workers.
      expect(t!.dataDeps.join(" "), slug).not.toMatch(/Steam Web API|FACEIT|sign-in|worker|licensed/i);
    }
  });

  it("never includes lookups, the report assistant, account, inventory or FACEIT tools", () => {
    for (const slug of ["report-cs2-player", "steam-profile-checker", "vac-ban-checker", "steam-game-ban-checker", "steamid-finder", "steam-vanity-url-resolver", "cs2-ban-tracker", "status", "cs2-player-count", "patch-tracker", "cs2-inventory-lookup", "cs2-inventory-value", "cs2-skin-price-comparison", "faceit-profile-finder", "faceit-stats"]) {
      expect(isEmbeddable(slug), slug).toBe(false);
    }
    for (const t of ALL_TOOLS) if (/inventory|faceit|ban|report|lookup|checker/.test(t.slug)) expect(isEmbeddable(t.slug), t.slug).toBe(false);
  });

  it("no embeddable tool source file calls the network", () => {
    // The components behind embeddable tools must not fetch anything; this guards the list against drift.
    const root = path.resolve(__dirname, "../../src/tools");
    for (const dir of ["sens", "config", "gameplay", "practice", "data"]) {
      for (const f of readdirSync(path.join(root, dir))) {
        if (!/\.tsx?$/.test(f)) continue;
        expect(readFileSync(path.join(root, dir, f), "utf8"), `${dir}/${f}`).not.toMatch(/\bfetch\(/);
      }
    }
  });

  it("gives every tool a sane suggested height", () => {
    for (const t of EMBEDDABLE_TOOLS) { expect(t.height).toBeGreaterThanOrEqual(300); expect(t.height).toBeLessThanOrEqual(1200); expect(embedHeight(t.slug)).toBe(t.height); }
    expect(embedHeight("not-a-tool")).toBe(560);
  });
});

describe("widget snippets and host parsing", () => {
  it("public ids from publicId('W') match the widget id pattern", () => {
    for (let i = 0; i < 50; i++) expect(publicId("W")).toMatch(WIDGET_ID_RE);
    for (const bad of ["W-123", "X-ABCDEFGHJK", "W-ABCDEFGHJK1", "W-abcdefghjk", "W-ABCDEFGHI0", "", "W-ABCDEFGHJK?x=1"]) expect(WIDGET_ID_RE.test(bad), bad).toBe(false);
  });

  it("builds both snippet variants for tracked and untracked embeds", () => {
    expect(embedPath("edpi-calculator")).toBe("/embed/edpi-calculator");
    expect(embedPath("edpi-calculator", "W-ABCDEFGHJK")).toBe("/embed/edpi-calculator?w=W-ABCDEFGHJK");
    const iframe = iframeSnippet({ slug: "edpi-calculator", name: "eDPI \"Calculator\" <x>", height: 440, publicId: "W-ABCDEFGHJK" });
    expect(iframe).toContain('src="https://cs2police.com/embed/edpi-calculator?w=W-ABCDEFGHJK"');
    expect(iframe).toContain('height="440"');
    expect(iframe).toContain("eDPI &quot;Calculator&quot; &lt;x&gt; by CS2Police");
    expect(iframe).not.toContain("<x>");
    expect(iframeSnippet({ slug: "edpi-calculator", name: "eDPI Calculator", height: 440 })).toContain('src="https://cs2police.com/embed/edpi-calculator"');
    const script = scriptSnippet({ slug: "cs2-sensitivity-converter", publicId: "W-ABCDEFGHJK" });
    expect(script).toBe('<div data-cs2police-widget="W-ABCDEFGHJK" data-tool="cs2-sensitivity-converter"></div>\n<script async src="https://cs2police.com/widget.js"></script>');
    expect(scriptSnippet({ slug: "edpi-calculator" })).toContain('data-cs2police-widget=""');
  });

  it("attribution links carry the widget utm parameters", () => {
    expect(attributionUrl("edpi-calculator", "W-ABCDEFGHJK")).toBe("https://cs2police.com/edpi-calculator?utm_source=widget&utm_medium=embed&utm_campaign=W-ABCDEFGHJK");
    expect(attributionUrl("edpi-calculator")).toBe("https://cs2police.com/edpi-calculator?utm_source=embed&utm_medium=embed&utm_campaign=edpi-calculator");
  });

  it("normalises a stated domain to a bare hostname or rejects it", () => {
    expect(normalizeDomain("Example.com")).toBe("example.com");
    expect(normalizeDomain(" https://www.Example.com/path?x=1#y ")).toBe("example.com");
    expect(normalizeDomain("http://user:pw@sub.example.co.uk:8080/")).toBe("sub.example.co.uk");
    expect(normalizeDomain("example.com.")).toBe("example.com");
    for (const bad of ["", "   ", "localhost", "exa mple.com", "-bad.com", "bad-.com", "a".repeat(120) + ".com", "javascript:alert(1)", "<script>.com", "1.2.3.4", "example..com"]) expect(normalizeDomain(bad), bad).toBeNull();
    expect(normalizeDomain(null)).toBeNull();
  });

  it("takes only a lower-cased hostname from a Referer, at most 100 characters", () => {
    expect(refHostOf("https://Blog.Example.com/some/page?secret=1#frag")).toBe("blog.example.com");
    expect(refHostOf("http://example.com:8080/x")).toBe("example.com");
    expect(refHostOf("https://example.com.")).toBe("example.com");
    expect(refHostOf(null)).toBe("");
    expect(refHostOf("")).toBe("");
    expect(refHostOf("not a url")).toBe("");
    expect(refHostOf("android-app://com.example/")).toBe("");
    expect(refHostOf("javascript:alert(1)")).toBe("");
    const long = `https://${"a".repeat(60)}.${"b".repeat(60)}.com/`;
    expect(refHostOf(long)).toHaveLength(100);
  });
});

describe("API v1 endpoints (pure)", () => {
  it("every body gets the attribution string and keeps its url", () => {
    const body = withAttribution(edpiEndpoint(q("dpi=800&sens=1.5")));
    expect(body.attribution).toBe(ATTRIBUTION);
    expect(ATTRIBUTION).toBe("Data and tools by CS2Police.com");
    expect(body.url).toMatch(/\/edpi-calculator$/);
  });

  it("steamid converts every accepted format with the site's own functions and makes no lookup", () => {
    const id = "76561198000107001";
    const want = allFormats(id);
    for (const input of [id, want.steamId2, want.steamId2Legacy, want.steamId3, `https://steamcommunity.com/profiles/${id}`]) {
      const r = steamIdEndpoint(q(`input=${encodeURIComponent(input)}`));
      expect(r).toMatchObject({ steamId64: id, steamId2: want.steamId2, steamId2Legacy: want.steamId2Legacy, steamId3: want.steamId3, accountId: want.accountId, hex: want.hex });
      expect(r.url).toMatch(/\/steamid-converter$/);
    }
    expect(fail(() => steamIdEndpoint(q(""))).code).toBe("missing_parameter");
    expect(fail(() => steamIdEndpoint(q("input=hello"))).status).toBe(400);
    expect(fail(() => steamIdEndpoint(q("input=12345678901234567"))).code).toBe("invalid_parameter");
    expect(fail(() => steamIdEndpoint(q("input=https://evil.example/profiles/76561198000107001"))).status).toBe(400);
    const vanity = fail(() => steamIdEndpoint(q("input=https://steamcommunity.com/id/somebody")));
    expect([vanity.status, vanity.code]).toEqual([422, "vanity_not_supported"]);
  });

  it("sensitivity/games lists exactly the converter's games", () => {
    const r = sensitivityGamesEndpoint() as unknown as { count: number; games: { id: string; min: number; max: number }[] };
    expect(r.games.map((g) => g.id).sort()).toEqual(Object.keys(GAMES).sort());
    expect(r.count).toBe(r.games.length);
    expect(r.games.find((g) => g.id === "valorant")).toMatchObject({ min: GAMES.valorant.min, max: GAMES.valorant.max });
  });

  it("sensitivity/convert returns what the tool's own function returns", () => {
    const r = sensitivityConvertEndpoint(q("from=valorant&to=cs2&sens=0.4&dpi=800")) as unknown as { to: { sensitivity: number; menuValue: number; withinGameRange: boolean }; cmPer360: number; url: string };
    const exact = convertSens("valorant", "cs2", 0.4)!;
    expect(r.to.sensitivity).toBeCloseTo(exact, 6);
    expect(r.to.menuValue).toBeCloseTo(exact, 3);
    expect(r.to.withinGameRange).toBe(true);
    expect(r.cmPer360).toBeCloseTo(cm360(800, exact)!, 2);
    expect(r.url).toMatch(/\/valorant-to-cs2-sensitivity$/);
    const noDpi = sensitivityConvertEndpoint(q("from=cs2&to=apex&sens=2")) as unknown as { dpi: null; cmPer360: null; to: { sensitivity: number } };
    expect(noDpi.dpi).toBeNull();
    expect(noDpi.cmPer360).toBeNull();
    expect(noDpi.to.sensitivity).toBe(2);
  });

  it("sensitivity/convert validates games, ranges and number syntax", () => {
    expect(fail(() => sensitivityConvertEndpoint(q("to=cs2&sens=1"))).code).toBe("missing_parameter");
    expect(fail(() => sensitivityConvertEndpoint(q("from=quake&to=cs2&sens=1"))).message).toMatch(/unknown game/);
    expect(fail(() => sensitivityConvertEndpoint(q("from=valorant&to=cs2"))).code).toBe("missing_parameter");
    for (const sens of ["abc", "-1", "1e3", "0x10", "Infinity", "NaN", "1,5", "0", "11"]) expect(fail(() => sensitivityConvertEndpoint(q(`from=valorant&to=cs2&sens=${sens}`))).status, sens).toBe(400);
    expect(fail(() => sensitivityConvertEndpoint(q("from=pubg&to=cs2&sens=101"))).status).toBe(400);
    expect(fail(() => sensitivityConvertEndpoint(q("from=valorant&to=cs2&sens=0.4&dpi=10"))).message).toMatch(/^dpi:/);
  });

  it("edpi and cm360 match the calculator functions and reject bad input", () => {
    expect(edpiEndpoint(q("dpi=800&sens=1.5"))).toMatchObject({ dpi: 800, sensitivity: 1.5, edpi: edpi(800, 1.5) });
    const c = cm360Endpoint(q("dpi=800&sens=1.5")) as unknown as { cmPer360: number; inchesPer360: number; yaw: number; edpi: number };
    expect(c.cmPer360).toBeCloseTo(cm360(800, 1.5)!, 3);
    expect(c.inchesPer360).toBeCloseTo(cm360(800, 1.5)! / 2.54, 3);
    expect(c.yaw).toBe(0.022);
    expect(c.edpi).toBe(1200);
    const y = cm360Endpoint(q("dpi=800&sens=1.5&yaw=0.044")) as unknown as { cmPer360: number };
    expect(y.cmPer360).toBeCloseTo(c.cmPer360 / 2, 2);
    for (const bad of ["dpi=800", "sens=1.5", "dpi=0&sens=1", "dpi=800&sens=0", "dpi=800&sens=101", "dpi=99999999&sens=1", "dpi=abc&sens=1", "dpi=800&sens=-2", "dpi=800&sens=1&yaw=0", "dpi=800&sens=1&yaw=2"]) {
      expect(fail(() => cm360Endpoint(q(bad))).status, bad).toBe(400);
      if (!bad.includes("yaw")) expect(fail(() => edpiEndpoint(q(bad))).status, bad).toBe(400);
    }
  });

  it("commands searches the real dataset with limit and category", () => {
    const all = commandsEndpoint(q("")) as unknown as { total: number; count: number; limit: number; commands: { name: string; url: string }[] };
    expect(all.total).toBe(COMMANDS.length);
    expect(all.limit).toBe(20);
    expect(all.commands).toHaveLength(20);
    const two = commandsEndpoint(q("q=crosshair&limit=2")) as unknown as typeof all;
    expect(two.commands).toHaveLength(2);
    expect(two.total).toBeGreaterThan(2);
    for (const c of two.commands) { expect(c.name).toMatch(/crosshair/); expect(c.url).toMatch(/\/commands\/[a-z0-9-]+$/); }
    const none = commandsEndpoint(q("q=zzzzqqqqxxxx")) as unknown as typeof all;
    expect([none.total, none.count, none.commands.length]).toEqual([0, 0, 0]);
    const cat = commandsEndpoint(q("category=crosshair&limit=50")) as unknown as { commands: { category: string }[] };
    expect(cat.commands.every((c) => c.category === "crosshair")).toBe(true);
    for (const bad of ["limit=0", "limit=51", "limit=abc", "limit=-1", "limit=2.5", `q=${"a".repeat(101)}`, "category=nope"]) expect(fail(() => commandsEndpoint(q(bad))).status, bad).toBe(400);
  });

  it("commands/{name} finds a command by name, encoded name or slug and 404s otherwise", () => {
    const first = COMMANDS[0];
    const r = commandEndpoint(q(""), { name: first.name }) as unknown as { name: string; syntax: string; examples: unknown[]; sources: string[]; url: string; details?: unknown };
    expect(r).toMatchObject({ name: first.name, slug: first.slug, syntax: first.syntax, summary: first.summary });
    expect(r.examples).toEqual(first.examples);
    expect(r.url).toMatch(new RegExp(`/commands/${first.slug}$`));
    expect(r.details).toBeUndefined();
    expect(commandEndpoint(q(""), { name: first.name.toUpperCase() })).toMatchObject({ slug: first.slug });
    expect(commandEndpoint(q(""), { name: first.slug })).toMatchObject({ name: first.name });
    const plus = COMMANDS.find((c) => c.name.startsWith("+"));
    if (plus) expect(commandEndpoint(q(""), { name: encodeURIComponent(plus.name) })).toMatchObject({ name: plus.name });
    const nf = fail(() => commandEndpoint(q(""), { name: "definitely_not_a_command" }));
    expect([nf.status, nf.code]).toEqual([404, "not_found"]);
    expect(fail(() => commandEndpoint(q(""), { name: "%E0%A4%A" })).status).toBe(404);
  });

  it("no endpoint output contains profile, ban, inventory or account data fields", () => {
    const bodies = [steamIdEndpoint(q("input=76561198000107001")), sensitivityConvertEndpoint(q("from=valorant&to=cs2&sens=0.4")), edpiEndpoint(q("dpi=800&sens=1")), cm360Endpoint(q("dpi=800&sens=1")), commandsEndpoint(q("limit=3"))];
    for (const b of bodies) expect(JSON.stringify(b)).not.toMatch(/"(personaName|avatar|vacBanned|communityBanned|numberOfVacBans|inventory|email|userId)"/i);
  });
});

/* ───────────── widget.js, run against a minimal fake DOM ───────────── */

type Listener = (e: unknown) => void;
function loadWidgetScript(scriptSrc: string, divs: Record<string, string>[]) {
  const listeners: Record<string, Listener[]> = {};
  const frames: { src: string; title: string; style: { cssText: string; height: string }; attrs: Record<string, string>; contentWindow: { posted: { msg: unknown; origin: string }[]; postMessage: (m: unknown, o: string) => void }; fire: (ev: string) => void }[] = [];
  const els = divs.map((attrs) => {
    const a: Record<string, string> = { ...attrs };
    return { getAttribute: (k: string) => (k in a ? a[k] : null), setAttribute: (k: string, v: string) => { a[k] = v; }, appendChild: () => {}, attrs: a };
  });
  const document = {
    currentScript: { src: scriptSrc },
    readyState: "complete",
    addEventListener: () => {},
    querySelectorAll: () => els,
    createElement: () => {
      const l: Record<string, (() => void)[]> = {};
      const f = {
        src: "", title: "", loading: "", attrs: {} as Record<string, string>,
        style: { cssText: "", height: "" },
        setAttribute(k: string, v: string) { this.attrs[k] = v; },
        addEventListener(ev: string, fn: () => void) { (l[ev] ??= []).push(fn); },
        contentWindow: { posted: [] as { msg: unknown; origin: string }[], postMessage(m: unknown, o: string) { this.posted.push({ msg: m, origin: o }); } },
        fire(ev: string) { for (const fn of l[ev] ?? []) fn(); },
      };
      frames.push(f);
      return f;
    },
  };
  const window: Record<string, unknown> = { addEventListener: (ev: string, fn: Listener) => { (listeners[ev] ??= []).push(fn); } };
  const code = readFileSync(path.resolve(__dirname, "../../public/widget.js"), "utf8");
  new Function("window", "document", "URL", code)(window, document, URL);
  return { frames, els, window, send: (e: unknown) => { for (const fn of listeners.message ?? []) fn(e); } };
}

describe("public/widget.js", () => {
  const code = readFileSync(path.resolve(__dirname, "../../public/widget.js"), "utf8");

  it("is small, dependency-free and never touches cookies, storage or the network", () => {
    expect(code.length).toBeLessThan(4000);
    expect(code.split("\n").length).toBeLessThan(80);
    expect(code).not.toMatch(/document\.cookie|localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon|eval\(|innerHTML/);
  });

  it("turns placeholder divs into frames that point only at cs2police.com", () => {
    const w = loadWidgetScript("https://cs2police.com/widget.js", [
      { "data-cs2police-widget": "W-ABCDEFGHJK", "data-tool": "cs2-sensitivity-converter" },
      { "data-cs2police-widget": "", "data-tool": "edpi-calculator", "data-height": "500" },
      { "data-cs2police-widget": "W-ABCDEFGHJK", "data-tool": "../../admin" },
      { "data-cs2police-widget": "\"><script>", "data-tool": "edpi-calculator" },
    ]);
    expect(w.frames.map((f) => f.src)).toEqual([
      "https://cs2police.com/embed/cs2-sensitivity-converter?w=W-ABCDEFGHJK",
      "https://cs2police.com/embed/edpi-calculator",
      "https://cs2police.com/embed/edpi-calculator",
    ]);
    expect(w.frames[1].style.cssText).toContain("height:500px");
    expect(w.frames[0].style.cssText).toContain("border:0");
    expect(w.frames[0].attrs.allow).toBe("clipboard-write");
    // Scanning again does not mount a second frame into the same placeholder.
    (w.window.CS2PoliceWidgets as { scan: () => void }).scan();
    expect(w.frames).toHaveLength(3);
  });

  it("uses a script served from another host only for its code, never as the frame origin", () => {
    const w = loadWidgetScript("https://evil.example/widget.js", [{ "data-cs2police-widget": "", "data-tool": "edpi-calculator" }]);
    expect(w.frames[0].src).toBe("https://cs2police.com/embed/edpi-calculator");
    const local = loadWidgetScript("http://localhost:3000/widget.js", [{ "data-cs2police-widget": "", "data-tool": "edpi-calculator" }]);
    expect(local.frames[0].src).toBe("http://localhost:3000/embed/edpi-calculator");
  });

  it("resizes only on messages from our origin and from a frame it created", () => {
    const w = loadWidgetScript("https://cs2police.com/widget.js", [{ "data-cs2police-widget": "", "data-tool": "edpi-calculator" }]);
    const f = w.frames[0];
    f.fire("load");
    expect(f.contentWindow.posted).toEqual([{ msg: { source: "cs2police-widget", type: "hello" }, origin: "https://cs2police.com" }]);
    const before = f.style.height;
    w.send({ origin: "https://evil.example", source: f.contentWindow, data: { source: "cs2police-widget", type: "resize", height: 900 } });
    w.send({ origin: "https://cs2police.com", source: {}, data: { source: "cs2police-widget", type: "resize", height: 900 } });
    w.send({ origin: "https://cs2police.com", source: f.contentWindow, data: { source: "someone-else", type: "resize", height: 900 } });
    w.send({ origin: "https://cs2police.com", source: f.contentWindow, data: { source: "cs2police-widget", type: "resize", height: "900" } });
    w.send({ origin: "https://cs2police.com", source: f.contentWindow, data: null });
    expect(f.style.height).toBe(before);
    w.send({ origin: "https://cs2police.com", source: f.contentWindow, data: { source: "cs2police-widget", type: "resize", height: 731.4 } });
    expect(f.style.height).toBe("731px");
    w.send({ origin: "https://cs2police.com", source: f.contentWindow, data: { source: "cs2police-widget", type: "resize", height: 999999 } });
    expect(f.style.height).toBe("6000px");
    w.send({ origin: "https://cs2police.com", source: f.contentWindow, data: { source: "cs2police-widget", type: "resize", height: 1 } });
    expect(f.style.height).toBe("120px");
    w.send({ origin: "https://cs2police.com", source: f.contentWindow, data: { source: "cs2police-widget", type: "ready" } });
    expect(f.contentWindow.posted).toHaveLength(2);
  });
});
