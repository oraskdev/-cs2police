import { describe, expect, it } from "vitest";
import { bindLine, clamp, cvarLine, fmtNum, quoteIfNeeded, renderCfg, sanitizePastedCommands, snap } from "@/tools/config/cfg.logic";

describe("cfg helpers", () => {
  it("formats numbers for the console", () => {
    expect(fmtNum(1)).toBe("1");
    expect(fmtNum(0.30000000000000004)).toBe("0.3");
    expect(fmtNum(-0)).toBe("0");
    expect(fmtNum(0.022, 5)).toBe("0.022");
    expect(fmtNum(NaN)).toBe("0");
  });
  it("clamps and snaps", () => {
    expect(clamp(5, 0, 2)).toBe(2);
    expect(clamp(NaN, 1, 2)).toBe(1);
    expect(snap(0.7300001, { min: 0.25, max: 1, step: 0.05 })).toBe(0.75);
    expect(snap(99, { min: 60, max: 68, step: 0.5 })).toBe(68);
  });
  it("builds lines", () => {
    expect(cvarLine("cl_radar_rotate", true)).toBe("cl_radar_rotate 1");
    expect(cvarLine("volume", 0.5)).toBe("volume 0.5");
    expect(cvarLine("name", "a b")).toBe('name "a b"');
    expect(quoteIfNeeded("")).toBe('""');
    expect(bindLine("KP_END", "buy ak47; buy m4a1")).toBe('bind "KP_END" "buy ak47; buy m4a1"');
  });
  it("renders commented sections and drops empty ones", () => {
    const out = renderCfg(["head"], [{ title: "A", lines: ["x 1"] }, { title: "Empty", lines: [] }, { title: "B", note: "n", lines: ["y 2"] }], ["end"]);
    expect(out).toBe("// head\n\n// ---- A ----\nx 1\n\n// ---- B ----\n// n\ny 2\n\nend\n");
  });
  it("sanitises pasted commands", () => {
    expect(sanitizePastedCommands('cl_crosshair_gap -2; cl_crosshairdot "1" // c\n<script>\n\n$(rm)\nbind "x" "slot1"')).toEqual(["cl_crosshair_gap -2", 'cl_crosshairdot "1"', 'bind "x" "slot1"']);
    expect(sanitizePastedCommands("a 1\n".repeat(200))).toHaveLength(80);
  });
});
