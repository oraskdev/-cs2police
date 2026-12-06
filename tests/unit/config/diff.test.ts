import { describe, expect, it } from "vitest";
import { diffConfigs, normalizeValue, parseConfig, patchCommands, splitCommands, tokenize } from "@/tools/config/diff.logic";

describe("config parsing", () => {
  it("splits on semicolons outside quotes and strips comments", () => {
    expect(splitCommands('sensitivity 2; bind "x" "slot1; slot2" // note')).toEqual(["sensitivity 2", 'bind "x" "slot1; slot2"']);
    expect(splitCommands("// only a comment")).toEqual([]);
    expect(tokenize('bind "KP_END" "buy ak47"')).toEqual(["bind", "KP_END", "buy ak47"]);
  });
  it("normalises values", () => {
    expect(normalizeValue("1.00")).toBe("1");
    expect(normalizeValue(" 0.50 ")).toBe("0.5");
    expect(normalizeValue("bottomleft")).toBe("bottomleft");
  });
  it("parses cvars, binds, aliases and bare commands", () => {
    const c = parseConfig('Sensitivity "1.20"\nbind MOUSE5 "+voicerecord"\nbind "x" slot12\nunbind x\nalias "+jt" "+jump"\nhost_writeconfig\nexec extra\necho "hi"\n???');
    expect(c.cvars.get("sensitivity")).toBe("1.2");
    expect([...c.binds]).toEqual([["mouse5", "+voicerecord"]]);
    expect(c.aliases.get("+jt")).toBe("+jump");
    expect([...c.commands]).toEqual(["host_writeconfig", "exec extra"]);
    expect(c.skipped).toBe(1);
  });
  it("handles unbindall and later lines overriding earlier ones", () => {
    const c = parseConfig('bind a "+left"\nvolume 1\nunbindall\nbind d "+right"\nvolume 0.3');
    expect([...c.binds.keys()]).toEqual(["d"]);
    expect(c.cvars.get("volume")).toBe("0.3");
  });
  it("reads CS2 .vcfg key-value files", () => {
    const vcfg = '"config"\n{\n\t"bindings"\n\t{\n\t\t"SPACE"\t\t"+jump"\n\t\t"q"\t"lastinv"\n\t}\n\t"analogbindings"\n\t{\n\t\t"MOUSE_X"\t"yaw"\n\t}\n}\n';
    const c = parseConfig(vcfg);
    expect(c.binds.get("space")).toBe("+jump");
    expect(c.binds.get("analog:mouse_x")).toBe("yaw");
    const conv = parseConfig('"config"\n{\n\t"convars"\n\t{\n\t\t"sensitivity"\t"1.250000"\n\t}\n}');
    expect(conv.cvars.get("sensitivity")).toBe("1.25");
  });
});

describe("config diff", () => {
  const A = '// old\nsensitivity "2.0"\nvolume 0.5\ncl_radar_scale 0.7\nbind "q" "lastinv"\nbind "x" "slot12"\nalias a "b"\nhost_writeconfig';
  const B = 'volume 0.50 // same\nCL_RADAR_SCALE 0.4\nsensitivity 2\nfps_max 400\nbind "Q" "lastinv"\nbind "x" "slot8"\nbind "MOUSE4" "+voicerecord"';
  it("ignores comments, quotes, case, ordering and number formatting", () => {
    const d = diffConfigs(A, B);
    const row = (k: string) => d.rows.find((r) => r.key === k)!;
    expect(row("sensitivity").status).toBe("same");
    expect(row("volume").status).toBe("same");
    expect(row("cl_radar_scale")).toMatchObject({ status: "changed", a: "0.7", b: "0.4" });
    expect(row("fps_max").status).toBe("added");
    expect(row("q")).toMatchObject({ kind: "bind", status: "same" });
    expect(row("x")).toMatchObject({ kind: "bind", status: "changed", a: "slot12", b: "slot8" });
    expect(row("mouse4").status).toBe("added");
    expect(row("a")).toMatchObject({ kind: "alias", status: "removed" });
    expect(row("host_writeconfig")).toMatchObject({ kind: "command", status: "removed" });
    expect(d.counts).toEqual({ added: 2, removed: 2, changed: 2, same: 3 });
  });
  it("reports identical configs as all-same and produces a patch", () => {
    const same = diffConfigs(A, A);
    expect(same.counts.added + same.counts.removed + same.counts.changed).toBe(0);
    expect(patchCommands(diffConfigs(A, B))).toEqual(["cl_radar_scale 0.4", "fps_max 400", 'bind "mouse4" "+voicerecord"', 'bind "x" "slot8"']);
    expect(patchCommands(diffConfigs('bind "k" "drop"', ""))).toEqual(['unbind "k"']);
    expect(diffConfigs("", "").rows).toEqual([]);
  });
});
