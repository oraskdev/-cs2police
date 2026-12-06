import { describe, expect, it } from "vitest";
import { DEFAULT_PRACTICE, needsCheats, practiceCfg, practiceSections, validKey } from "@/tools/config/practice.logic";
import { DEFAULT_LAUNCH, LAUNCH_OPTIONS, OBSOLETE_OPTIONS, auditLaunchString, buildLaunchString, toggleLaunch } from "@/tools/config/launch.logic";

describe("practice config", () => {
  it("adds sv_cheats only when a cheat-protected feature is on", () => {
    const off = { ...DEFAULT_PRACTICE, infiniteAmmo: 0 as const, botsFrozen: false, botsDontShoot: false };
    expect(needsCheats(off)).toBe(false);
    expect(practiceCfg(off)).not.toContain("sv_cheats");
    expect(needsCheats(DEFAULT_PRACTICE)).toBe(true);
    expect(practiceCfg(DEFAULT_PRACTICE)).toContain("sv_cheats 1");
    expect(needsCheats({ ...off, noclipKey: "n" })).toBe(true);
  });
  it("produces the expected default file", () => {
    const cfg = practiceCfg(DEFAULT_PRACTICE);
    for (const l of ["mp_roundtime_defuse 60", "mp_freezetime 0", "mp_buy_anywhere 1", "mp_maxmoney 65535", "sv_infinite_ammo 2", "ammo_grenade_limit_total 5",
      "sv_grenade_trajectory_prac_pipreview 1", "sv_grenade_trajectory_prac_trailtime 8", "bot_kick", "bot_stop 1", "mp_warmup_end", "mp_restartgame 1"]) expect(cfg).toContain(l);
    expect(cfg).toMatch(/private \/ offline practice servers only/);
    expect(cfg).not.toMatch(/sv_grenade_trajectory 1|sv_grenade_trajectory_time|cl_grenadepreview|mp_do_warmup_period/);
    expect(cfg.endsWith("\n")).toBe(true);
  });
  it("clamps the trail time, validates keys and builds binds", () => {
    const s = { ...DEFAULT_PRACTICE, trailSeconds: 99, noclipKey: "mouse5", rethrowKey: "bad key!", botPlaceKey: "j", bots: "one-each" as const };
    const cfg = practiceCfg(s);
    expect(cfg).toContain("sv_grenade_trajectory_prac_trailtime 8");
    expect(cfg).toContain('bind "MOUSE5" "noclip"');
    expect(cfg).toContain('bind "J" "bot_place"');
    expect(cfg).not.toContain("sv_rethrow_last_grenade");
    expect(cfg).toContain("bot_add_ct");
    expect(validKey("")).toBe(false);
    expect(practiceSections(s).map((x) => x.title)).toContain("Practice binds");
  });
});

describe("launch options", () => {
  it("builds a string with flags before + commands", () => {
    expect(buildLaunchString(DEFAULT_LAUNCH)).toBe("-console +exec autoexec");
    const s = { selected: ["exec", "fpsmax", "res", "refresh", "console"], args: { fpsmax: 400, refresh: 9999 }, width: 1280, height: 960 };
    expect(buildLaunchString(s)).toBe("-console -refresh 600 -w 1280 -h 960 +exec autoexec +fps_max 400");
  });
  it("resolves conflicts when toggling", () => {
    let s = toggleLaunch(DEFAULT_LAUNCH, "fullscreen");
    s = toggleLaunch(s, "sw");
    expect(s.selected).toContain("sw");
    expect(s.selected).not.toContain("fullscreen");
    expect(toggleLaunch(s, "sw").selected).not.toContain("sw");
    expect(toggleLaunch(s, "nope")).toBe(s);
  });
  it("never offers obsolete options as toggles and audits pasted strings", () => {
    const flags = LAUNCH_OPTIONS.map((o) => o.flag.split(" ")[0]);
    for (const dead of ["-tickrate", "-nojoy", "-d3d9ex", "+cl_forcepreload", "+mat_queue_mode"]) expect(flags).not.toContain(dead);
    expect(OBSOLETE_OPTIONS.length).toBeGreaterThanOrEqual(6);
    const audit = auditLaunchString("-novid -tickrate 128 -nojoy -high +cl_updaterate 128 -console +exec autoexec -foo");
    const by = Object.fromEntries(audit.map((a) => [a.token, a.status]));
    expect(by).toEqual({ "-novid": "unconfirmed", "-tickrate": "obsolete", "-nojoy": "obsolete", "-high": "unconfirmed", "+cl_updaterate": "obsolete", "-console": "works", "+exec": "works", "-foo": "unknown" });
  });
});
