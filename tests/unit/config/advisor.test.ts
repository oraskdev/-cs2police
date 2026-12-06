import { describe, expect, it } from "vitest";
import { DEFAULT_FPS_INPUT, DEFAULT_HARDWARE, HARDWARE_RULES, VALVE_MINIMUM, adviseHardware, buildFpsAdvice, estimateBottleneck } from "@/tools/config/advisor.logic";

describe("FPS optimisation advisor", () => {
  it("estimates the limiting component from classes and resolution", () => {
    expect(estimateBottleneck({ gpu: "entry", cpu: "modern", resolution: "1440" }).bottleneck).toBe("gpu");
    expect(estimateBottleneck({ gpu: "high", cpu: "old", resolution: "1080" }).bottleneck).toBe("cpu");
    expect(estimateBottleneck({ gpu: "mid", cpu: "mid", resolution: "1080" }).bottleneck).toBe("mixed");
  });
  it("puts pixel-count steps first for GPU-limited systems below refresh", () => {
    const a = buildFpsAdvice({ gpu: "entry", cpu: "modern", resolution: "1440", avgFps: 70, monitorHz: 144, priority: "fps", laptop: false });
    expect(a.belowRefresh).toBe(true);
    expect(a.items.slice(0, 3).map((i) => i.id)).toContain("fsr");
    expect(a.items.find((i) => i.id === "vsync-off")).toBeDefined();
    expect(a.items.find((i) => i.id === "cap")).toBeUndefined();
  });
  it("omits resolution scaling for CPU-limited systems and favours system steps", () => {
    const a = buildFpsAdvice({ gpu: "high", cpu: "old", resolution: "1080", avgFps: 180, monitorHz: 144, priority: "balanced", laptop: true });
    expect(a.bottleneck).toBe("cpu");
    expect(a.items.find((i) => i.id === "fsr")).toBeUndefined();
    expect(a.items.find((i) => i.id === "background")?.impact).toBe("high");
    expect(a.items.find((i) => i.id === "power")).toBeDefined();
    expect(a.items.find((i) => i.id === "cap")).toBeDefined();
    expect(a.belowRefresh).toBe(false);
  });
  it("ranks costly visual changes lower when visibility is the priority", () => {
    const base = { ...DEFAULT_FPS_INPUT, gpu: "entry" as const, cpu: "modern" as const, resolution: "1440" as const, avgFps: 90 };
    const rank = (p: "fps" | "visibility") => buildFpsAdvice({ ...base, priority: p }).items.findIndex((i) => i.id === "fsr");
    expect(rank("visibility")).toBeGreaterThan(rank("fps"));
  });
  it("is sorted, complete and contains no FPS predictions", () => {
    const a = buildFpsAdvice(DEFAULT_FPS_INPUT);
    for (let i = 1; i < a.items.length; i++) expect(a.items[i - 1].score).toBeGreaterThanOrEqual(a.items[i].score);
    for (const it of a.items) {
      expect(["high", "medium", "low"]).toContain(it.impact);
      expect(["none", "low", "medium", "high"]).toContain(it.visualCost);
      expect(`${it.title} ${it.action} ${it.why}`).not.toMatch(/\+\s?\d+\s?(fps|%)|\d+\s?%\s+(more|faster|gain)/i);
    }
    expect(a.items.length).toBeGreaterThanOrEqual(15);
  });
});

describe("hardware settings advisor", () => {
  it("encodes Valve's published minimum", () => {
    expect(VALVE_MINIMUM).toMatchObject({ ramGb: 8, cpuThreads: 4, vramGb: 1, storageGb: 85, os: "Windows 10" });
  });
  it("flags systems below minimum", () => {
    const a = adviseHardware({ ...DEFAULT_HARDWARE, ramGb: 4, cpuThreads: 2 });
    expect(a.meetsMinimum).toBe(false);
    expect(a.shortfalls).toHaveLength(2);
    expect(a.preset).toBe("Low");
  });
  it("takes the lowest sub-score as the tier", () => {
    expect(adviseHardware({ ...DEFAULT_HARDWARE, ramGb: 32, cpuThreads: 16, vramGb: 12 }).preset).toBe("Very High");
    expect(adviseHardware({ ...DEFAULT_HARDWARE, ramGb: 32, cpuThreads: 4, vramGb: 12 }).preset).toBe("Low");
    expect(adviseHardware({ ...DEFAULT_HARDWARE, ramGb: 8, cpuThreads: 16, vramGb: 12 }).preset).toBe("Medium");
    expect(adviseHardware(DEFAULT_HARDWARE).preset).toBe("High");
    expect(adviseHardware({ ...DEFAULT_HARDWARE, resolution: "2160" }).preset).toBe("Low");
    expect(adviseHardware({ ...DEFAULT_HARDWARE, vramGb: 4, resolution: "below1080" }).tier).toBe(2);
  });
  it("derives settings from the documented rules", () => {
    const a = adviseHardware({ ...DEFAULT_HARDWARE, vramGb: 2 });
    const get = (n: string) => a.settings.find((s) => s.setting === n)?.value;
    expect(get("Model / Texture Detail")).toBe("Low");
    expect(get("Multisampling Anti-Aliasing Mode")).toBe("CMAA2");
    expect(get("Dynamic Shadows")).toBe("All");
    expect(get("Boost Player Contrast")).toBe("Enabled");
    const ids = new Set(HARDWARE_RULES.map((r) => r.id));
    for (const s of [...a.settings, ...a.latency]) expect(ids.has(s.rule)).toBe(true);
  });
  it("gives vendor-specific latency guidance", () => {
    expect(adviseHardware({ ...DEFAULT_HARDWARE, vendor: "nvidia", vrr: true }).latency.map((l) => l.setting)).toEqual(["NVIDIA Reflex Low Latency", "G-Sync + V-Sync + Reflex"]);
    expect(adviseHardware({ ...DEFAULT_HARDWARE, vendor: "amd" }).latency[0].setting).toBe("AMD Anti-Lag 2");
    expect(adviseHardware({ ...DEFAULT_HARDWARE, vendor: "intel" }).latency.at(-1)?.setting).toBe("Wait for Vertical Sync");
  });
});
