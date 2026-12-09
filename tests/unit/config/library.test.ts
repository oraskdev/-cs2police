import { describe, expect, it } from "vitest";
import {
  LIBRARY_RATING_MIN, commandSetHash, crosshairFromText, guessType, hasHtml, hasLink, isIndexable, slugBase, summarizeLibraryRatings, textHash, validateSubmission,
} from "@/lib/config-library/shared";
import { DEFAULT_CROSSHAIR, encodeShareCode } from "@/tools/config/crosshair.logic";
import { sanitizeCard } from "@/lib/cards/types";

const ok = (text: string, extra: Partial<{ title: string; description: string; type: string }> = {}) =>
  validateSubmission({ title: "My config", description: "", type: "autoexec", text, ...extra });
const codes = (text: string, extra = {}) => ok(text, extra).findings.map((f) => `${f.severity}:${f.code}`);

describe("library validation: blocked outright", () => {
  it("refuses sv_cheats and cheat-protected commands, also inside binds", () => {
    expect(ok("sv_cheats 1\nsensitivity 1").blocked).toBe(true);
    expect(codes("sensitivity 1\nbind f noclip")).toContain("block:cheat_noclip");
    expect(codes('bind x "host_timescale 0.5"')).toContain("block:cheat_host_timescale");
    expect(codes("cl_allow_multi_input_binds 1")).toContain("block:cheat_cl_allow_multi_input_binds");
  });
  it("refuses multi-action (jump-throw) and null-bind / snap-tap scripts", () => {
    expect(codes('alias "+jumpthrow" "+jump;-attack"\nalias "-jumpthrow" "-jump"\nbind alt +jumpthrow')).toContain("block:multi_action");
    expect(codes('bind space "+jump; +duck"')).toContain("block:multi_action");
    expect(codes('alias +mleft "-moveright; +moveleft"\nalias -mleft "-moveleft"\nbind a +mleft')).toContain("block:null_bind");
  });
  it("refuses looping aliases but allows toggle aliases", () => {
    expect(codes('alias a "b"\nalias b "c"\nalias c "a"\nbind x a')).toContain("block:alias_loop");
    const toggle = 'alias t "t_on"\nalias t_on "cl_righthand 0; alias t t_off"\nalias t_off "cl_righthand 1; alias t t_on"\nbind q t';
    expect(codes(toggle)).not.toContain("block:alias_loop");
    expect(ok(toggle).blocked).toBe(false);
  });
  it("refuses wait scripts, server passwords and alias floods", () => {
    expect(ok('alias spin "+right; wait; -right"').blocked).toBe(true);
    expect(codes("rcon_password hunter2")).toContain("block:deny_rcon_password");
    const flood = Array.from({ length: 101 }, (_, i) => `alias a${i} "echo ${i}"`).join("\n");
    expect(codes(flood)).toContain("block:alias_abuse");
  });
  it("refuses links and HTML in title, description and text", () => {
    expect(codes("sensitivity 1", { description: "get more at https://example.com" })).toContain("block:link_description");
    expect(codes("sensitivity 1 // from mycfgs.gg")).toContain("block:link_config");
    expect(codes("sensitivity 1", { title: "<b>bold</b> cfg" })).toContain("block:html_title");
    expect(hasLink("exec autoexec.cfg")).toBe(false);
    expect(hasLink("viewmodel_offset_x 2.5")).toBe(false);
    expect(hasHtml("cl_crosshairsize 2 < 3")).toBe(false);
  });
  it("refuses oversized, empty and non-config text", () => {
    expect(codes("x 1\n".repeat(3000))).toContain("block:oversized");
    expect(codes(Array.from({ length: 450 }, (_, i) => `bind f${i} slot1`).join("\n"))).toContain("block:too_many_lines");
    expect(codes("   ")).toContain("block:empty");
    expect(codes("sensitivity 1", { title: "x" })).toContain("block:title_length");
    expect(codes("sensitivity 1", { type: "practice" })).toContain("block:type");
  });
});

describe("library validation: review queue vs auto-approve", () => {
  it("auto-approves a clean config", () => {
    const v = ok("sensitivity 1.2\nzoom_sensitivity_ratio 1\nbind mwheeldown +jump\nbind f +lookatweapon\nbind kp_end \"buy ak47; buy m4a1\"");
    expect(v.blocked).toBe(false);
    expect(v.needsReview).toBe(false);
  });
  it("queues mostly-unknown commands, large scripts, chat binds and turn binds", () => {
    expect(ok("foo_a 1\nfoo_b 2\nfoo_c 3\nfoo_d 4\nsensitivity 1").needsReview).toBe(true);
    expect(ok(Array.from({ length: 45 }, (_, i) => `alias a${i} "echo ${i}"`).join("\n")).needsReview).toBe(true);
    expect(ok(Array.from({ length: 4 }, (_, i) => `bind f${i + 1} "say gg ${i}"`).join("\n")).needsReview).toBe(true);
    expect(codes("bind mouse3 +left")).toContain("review:turn_bind");
  });
  it("flags server-only commands as information only", () => {
    const v = ok("sensitivity 1\nmp_roundtime 2");
    expect(v.findings.find((f) => f.code === "server_only")?.severity).toBe("info");
  });
});

describe("duplicate detection hashes", () => {
  const a = "sensitivity 1.0\n// my sens\nzoom_sensitivity_ratio 1\n";
  it("exact: same statements regardless of comments, quoting, case and number format", () => {
    expect(textHash(a)).toBe(textHash('SENSITIVITY "1"\n\nzoom_sensitivity_ratio 1.00 // x'));
    expect(textHash(a)).not.toBe(textHash("zoom_sensitivity_ratio 1\nsensitivity 1"));
  });
  it("near: same command set in any order, repeated lines ignored", () => {
    expect(commandSetHash(a)).toBe(commandSetHash("zoom_sensitivity_ratio 1\nsensitivity 1\nsensitivity 1"));
    expect(commandSetHash(a)).not.toBe(commandSetHash("zoom_sensitivity_ratio 1\nsensitivity 1.1"));
  });
});

describe("ratings, indexing and helpers", () => {
  it("shows the average only from the minimum number of real ratings", () => {
    expect(LIBRARY_RATING_MIN).toBe(3);
    expect(summarizeLibraryRatings(2, 10)).toEqual({ enough: false, average: null, count: 2, mine: null });
    expect(summarizeLibraryRatings(3, 13, 5)).toEqual({ enough: true, average: 4.3, count: 3, mine: 5 });
  });
  it("indexes only approved configs with a long description or a crosshair", () => {
    const long = "x".repeat(80);
    expect(isIndexable({ status: "approved", description: long, hasCrosshair: false })).toBe(true);
    expect(isIndexable({ status: "approved", description: "short", hasCrosshair: true })).toBe(true);
    expect(isIndexable({ status: "approved", description: "short", hasCrosshair: false })).toBe(false);
    expect(isIndexable({ status: "pending", description: long, hasCrosshair: true })).toBe(false);
  });
  it("draws crosshairs from current commands or a share code, never from legacy units alone", () => {
    expect(crosshairFromText("cl_crosshair_length 5\ncl_crosshair_gap -2\ncl_crosshaircolor_r 255")).toMatchObject({ length: 5, gap: -2, red: 255 });
    const code = encodeShareCode({ ...DEFAULT_CROSSHAIR, length: 9, thickness: 3 });
    expect(crosshairFromText(`// my crosshair\n// ${code}`)).toMatchObject({ length: 9, thickness: 3 });
    expect(crosshairFromText("cl_crosshairsize 2\ncl_crosshairgap -1")).toBeNull();
  });
  it("guesses types and makes safe slugs", () => {
    expect(guessType('bind kp_end "buy ak47"\nbind kp_down "buy awp"')).toBe("buybinds");
    expect(guessType("viewmodel_fov 68\nviewmodel_offset_x 2.5\nviewmodel_offset_y 0")).toBe("viewmodel");
    expect(slugBase("Small <green> dot!! crosshair")).toBe("small-green-dot-crosshair");
    expect(slugBase("!!!")).toBe("config");
  });
  it("cards drop a SteamID except on inventory cards, and only a valid one", () => {
    expect(sanitizeCard({ kind: "match", eyebrow: "", title: "t", stats: [], source: "s", steamId: "76561198000000001" }).steamId).toBeNull();
    expect(sanitizeCard({ kind: "inventory", eyebrow: "", title: "t", stats: [], source: "s", steamId: "76561198000000001" }).steamId).toBe("76561198000000001");
    expect(sanitizeCard({ kind: "inventory", eyebrow: "", title: "t", stats: [], source: "s", steamId: "not-an-id" }).steamId).toBeNull();
  });
});
