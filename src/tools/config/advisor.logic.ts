/**
 * Rule-based advisors (FPS optimisation checklist and hardware settings advisor).
 * Deliberately contains no FPS predictions: impact is a relative class (high / medium / low), not a number.
 * Setting names are the ones shown in CS2's Video and Advanced Video menus. Minimum requirements are the ones
 * Valve publishes on the CS2 Steam store page (checked 2026-12-06).
 */

export type Impact = "high" | "medium" | "low";
export type VisualCost = "none" | "low" | "medium" | "high";

/** Valve's published minimum requirements for Windows (Steam store page, app 730). */
export const VALVE_MINIMUM = {
  os: "Windows 10",
  cpu: "4 hardware CPU threads - Intel Core i5 750 or higher",
  cpuThreads: 4,
  ramGb: 8,
  gpu: "Video card must be 1 GB or more and should be DirectX 11-compatible with support for Shader Model 5.0",
  vramGb: 1,
  storageGb: 85,
} as const;

/* ------------------------------------------------------------------ FPS optimiser */

export type GpuTier = "integrated" | "entry" | "mid" | "high";
export type CpuClass = "old" | "mid" | "modern";
export type Resolution = "below1080" | "1080" | "1440" | "2160";
export type Priority = "fps" | "balanced" | "visibility";

export type FpsInput = { gpu: GpuTier; cpu: CpuClass; resolution: Resolution; avgFps: number; monitorHz: number; priority: Priority; laptop: boolean };

export const DEFAULT_FPS_INPUT: FpsInput = { gpu: "mid", cpu: "mid", resolution: "1080", avgFps: 140, monitorHz: 144, priority: "balanced", laptop: false };

export type Bottleneck = "gpu" | "cpu" | "mixed";
export type ChecklistItem = { id: string; kind: "video" | "system"; title: string; action: string; why: string; impact: Impact; visualCost: VisualCost; score: number };
export type FpsAdvice = { bottleneck: Bottleneck; bottleneckWhy: string; belowRefresh: boolean; headline: string; items: ChecklistItem[] };

const GPU_RANK: Record<GpuTier, number> = { integrated: 0, entry: 1, mid: 2, high: 3 };
const CPU_RANK: Record<CpuClass, number> = { old: 0, mid: 1.5, modern: 3 };
const RES_LOAD: Record<Resolution, number> = { below1080: -1, "1080": 0, "1440": 1, "2160": 2 };
const IMPACT_SCORE: Record<Impact, number> = { high: 30, medium: 20, low: 10 };
const COST_PENALTY: Record<VisualCost, number> = { none: 0, low: 1, medium: 4, high: 8 };

/** Heuristic: compares the GPU class, discounted by resolution load, with the CPU class. */
export function estimateBottleneck(i: Pick<FpsInput, "gpu" | "cpu" | "resolution">): { bottleneck: Bottleneck; why: string } {
  const gpu = GPU_RANK[i.gpu] - RES_LOAD[i.resolution];
  const cpu = CPU_RANK[i.cpu];
  if (gpu - cpu <= -1) return { bottleneck: "gpu", why: "Your graphics card class is weak relative to your CPU at this resolution, so settings that reduce pixel and shading work should help most." };
  if (gpu - cpu >= 1) return { bottleneck: "cpu", why: "Your graphics card has headroom relative to your CPU, so lowering resolution is unlikely to add much; CPU-side and system steps matter more." };
  return { bottleneck: "mixed", why: "Your CPU and GPU classes are roughly matched at this resolution, so both graphics and system steps can contribute." };
}

const up = (i: Impact): Impact => (i === "low" ? "medium" : "high");
const down = (i: Impact): Impact => (i === "high" ? "medium" : "low");

export function buildFpsAdvice(input: FpsInput): FpsAdvice {
  const hz = Math.max(30, Math.min(1000, Math.round(input.monitorHz || 60)));
  const fps = Math.max(1, Math.min(2000, Math.round(input.avgFps || 1)));
  const { bottleneck, why } = estimateBottleneck(input);
  const belowRefresh = fps < hz;
  const g = (base: Impact): Impact => (bottleneck === "gpu" ? up(base) : bottleneck === "cpu" ? down(base) : base);
  const c = (base: Impact): Impact => (bottleneck === "cpu" ? up(base) : bottleneck === "gpu" ? down(base) : base);
  const items: Omit<ChecklistItem, "score">[] = [];
  const add = (it: Omit<ChecklistItem, "score">) => items.push(it);

  add({ id: "refresh", kind: "system", title: "Run the display at its maximum refresh rate", action: `In Windows display settings and CS2 Video settings, confirm the refresh rate reads ${hz} Hz.`, why: "CS2 itself shows a recommendation popup when the display runs below its maximum. It costs no frames and affects how every frame is presented.", impact: "high", visualCost: "none" });
  add({ id: "drivers", kind: "system", title: "Update the graphics driver", action: "Install the current driver from NVIDIA, AMD or Intel, then restart.", why: "Release notes for CS2 regularly mention vendor-specific rendering fixes; an old driver can miss them.", impact: "medium", visualCost: "none" });
  add({ id: "background", kind: "system", title: "Close background programs and overlays", action: "Quit browsers, launchers, RGB suites and recording overlays you are not using before you queue.", why: "They compete for CPU time and memory with a game whose frame time is often CPU-bound.", impact: c("medium"), visualCost: "none" });
  if (input.laptop) add({ id: "power", kind: "system", title: "Plug in and use the performance power mode", action: "Use mains power, select the best-performance power mode and make sure CS2 runs on the dedicated GPU.", why: "Laptops throttle CPU and GPU heavily on battery or in balanced modes.", impact: "high", visualCost: "none" });
  add({ id: "thermals", kind: "system", title: "Check temperatures", action: "Watch CPU and GPU temperatures during a deathmatch; clean dust filters if either sits at its thermal limit.", why: "Thermal throttling shows up as FPS that starts fine and drops after several minutes.", impact: input.laptop ? "medium" : "low", visualCost: "none" });
  add({ id: "fullscreen", kind: "video", title: "Use Fullscreen display mode", action: "Video > Display Mode > Fullscreen.", why: "Exclusive fullscreen gives the game direct control of presentation, and options such as the Refresh Rate selector apply fully there.", impact: "low", visualCost: "none" });

  const fsrRelevant = bottleneck !== "cpu" && (input.gpu === "integrated" || input.gpu === "entry" || input.resolution === "2160" || input.resolution === "1440");
  if (fsrRelevant) add({ id: "fsr", kind: "video", title: "Lower the render resolution or enable FidelityFX Super Resolution", action: "Advanced Video > FidelityFX Super Resolution: start at Quality; or choose a lower Resolution in Video.", why: "Rendering fewer pixels is the largest single reduction in GPU work. The image becomes softer, which makes distant players harder to read.", impact: g("high"), visualCost: "high" });
  add({ id: "msaa", kind: "video", title: "Reduce Multisampling Anti-Aliasing Mode", action: input.priority === "fps" ? "Advanced Video > Multisampling Anti-Aliasing Mode: CMAA2 or None." : "Advanced Video > Multisampling Anti-Aliasing Mode: step down one level (for example 4x MSAA to 2x MSAA or CMAA2).", why: "MSAA multiplies the work done on geometry edges. CMAA2 is a cheaper post-process alternative; None is cheapest but leaves jagged edges that shimmer when you move.", impact: g("medium"), visualCost: "medium" });
  add({ id: "shadows", kind: "video", title: "Lower Global Shadow Quality", action: input.priority === "visibility" ? "Advanced Video > Global Shadow Quality: Medium, and keep Dynamic Shadows on All." : "Advanced Video > Global Shadow Quality: Low or Medium. Decide separately whether to keep Dynamic Shadows on All.", why: "Shadow rendering costs both CPU and GPU time. Player shadows can reveal an opponent before the model is visible, so many players keep Dynamic Shadows on All even at low quality.", impact: "medium", visualCost: "medium" });
  add({ id: "ao", kind: "video", title: "Turn Ambient Occlusion down or off", action: "Advanced Video > Ambient Occlusion: Disabled or Medium.", why: "Ambient occlusion adds contact shading for depth. It has no gameplay information and a steady GPU cost.", impact: g("medium"), visualCost: "low" });
  add({ id: "shader", kind: "video", title: "Set Shader Detail to Low", action: "Advanced Video > Shader Detail: Low.", why: "Reduces per-pixel lighting work on surfaces. Reflections and material detail become simpler.", impact: g("medium"), visualCost: "low" });
  add({ id: "particles", kind: "video", title: "Set Particle Detail to Low", action: "Advanced Video > Particle Detail: Low.", why: "Matters most in the moments that hurt most: smokes, molotovs and sustained fire. Effects look less dense.", impact: "medium", visualCost: "low" });
  add({ id: "hdr", kind: "video", title: "Set High Dynamic Range to Performance", action: "Advanced Video > High Dynamic Range: Performance.", why: "The cheaper of the two HDR rendering modes. Valve improved its quality in the 8 November 2023 update; compare both on your display.", impact: g("low"), visualCost: "low" });
  add({ id: "textures", kind: "video", title: "Match Model / Texture Detail to your video memory", action: "Advanced Video > Model / Texture Detail: Low on 2 GB cards, Medium on 4 GB, High with 6 GB or more.", why: "Texture detail mainly uses video memory rather than frame time. It only costs FPS when the card runs out of memory, which shows as stutter.", impact: input.gpu === "integrated" || input.gpu === "entry" ? "medium" : "low", visualCost: "low" });
  add({ id: "filtering", kind: "video", title: "Reduce Texture Filtering Mode only as a last step", action: "Advanced Video > Texture Filtering Mode: Bilinear or Trilinear.", why: "Anisotropic filtering is cheap on dedicated cards. Lowering it blurs floors and walls at shallow angles for a small gain.", impact: input.gpu === "integrated" ? "medium" : "low", visualCost: "medium" });
  add({ id: "contrast", kind: "video", title: "Keep Boost Player Contrast enabled", action: "Advanced Video > Boost Player Contrast: Enabled.", why: "This is a visibility feature, not a performance one: it makes player models stand out from the background. Its cost is small, so turning it off is rarely worth it.", impact: "low", visualCost: "none" });

  if (belowRefresh) {
    add({ id: "vsync-off", kind: "video", title: "Do not use V-Sync while FPS is below the refresh rate", action: "Advanced Video > Wait for Vertical Sync: Disabled, until your average FPS is comfortably above your refresh rate.", why: "With V-Sync on and FPS below refresh, frames wait for the next refresh and input latency rises.", impact: "medium", visualCost: "low" });
  } else {
    add({ id: "cap", kind: "video", title: "Set a frame-rate cap you can hold", action: "Advanced Video > Frame Pacing > Maximum FPS In Game: pick a value you stay above in fights, or leave it at 0 (no limit) and compare.", why: "A cap you can sustain gives steadier frame times than an uncapped rate that swings widely. Note that fps_max cannot be changed while connected to a server.", impact: "low", visualCost: "none" });
    add({ id: "vrr", kind: "video", title: "If you have a G-Sync display, consider Valve's recommended combination", action: "Enable G-Sync in the driver, then V-Sync and NVIDIA Reflex in CS2.", why: "Valve's 25 June 2024 release notes recommend enabling all three together when available; this limits FPS to about the refresh rate in exchange for smooth, tear-free frames.", impact: "low", visualCost: "none" });
  }
  add({ id: "latency", kind: "video", title: "Enable the low-latency mode for your GPU", action: "Advanced Video: NVIDIA Reflex Low Latency (NVIDIA cards) or AMD Anti-Lag 2 (supported AMD cards).", why: "These reduce input latency rather than raise FPS. They help most when the GPU is the limiting part.", impact: bottleneck === "gpu" ? "medium" : "low", visualCost: "none" });

  const prefer = (it: Omit<ChecklistItem, "score">): number => {
    let s = IMPACT_SCORE[it.impact];
    const penalty = COST_PENALTY[it.visualCost];
    s -= input.priority === "fps" ? penalty * 0.25 : input.priority === "visibility" ? penalty * 1.5 : penalty;
    if (it.kind === "system") s += 2; // free steps first among equals
    if (it.id === "fsr" && bottleneck === "gpu") s += 3; // pixel count is the largest GPU lever
    if (!belowRefresh && it.kind === "video" && it.visualCost !== "none") s -= 3; // already above refresh: be conservative
    return Number(s.toFixed(2));
  };
  const scored = items.map((it) => ({ ...it, score: prefer(it) })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const headline = belowRefresh
    ? `Your average of ${fps} FPS is below your ${hz} Hz refresh rate, so the checklist leans towards steps that raise frame rate.`
    : `Your average of ${fps} FPS already exceeds your ${hz} Hz refresh rate, so the checklist favours consistency and latency over raw FPS.`;
  return { bottleneck, bottleneckWhy: why, belowRefresh, headline, items: scored };
}

/* ------------------------------------------------------------------ hardware advisor */

export type GpuVendor = "nvidia" | "amd" | "intel";
export type HardwareInput = { ramGb: number; cpuThreads: number; vramGb: number; refreshHz: number; resolution: Resolution; vendor: GpuVendor; vrr: boolean };
export const DEFAULT_HARDWARE: HardwareInput = { ramGb: 16, cpuThreads: 8, vramGb: 6, refreshHz: 144, resolution: "1080", vendor: "nvidia", vrr: false };

export type Preset = "Low" | "Medium" | "High" | "Very High";
export type SettingAdvice = { setting: string; value: string; reason: string; rule: string };
export type HardwareAdvice = {
  meetsMinimum: boolean; shortfalls: string[]; tier: 0 | 1 | 2 | 3; preset: Preset;
  settings: SettingAdvice[]; latency: SettingAdvice[]; notes: string[];
};

/** The transparent rule table shown to the user. */
export const HARDWARE_RULES: { id: string; rule: string }[] = [
  { id: "R1", rule: "Below Valve's minimum (under 8 GB RAM, under 4 CPU threads or under 1 GB video memory): tier 0, Low preset." },
  { id: "R2", rule: "Tier is the lowest of three sub-scores: video memory (≤2 GB = 0, 3–4 GB = 1, 5–7 GB = 2, ≥8 GB = 3), CPU threads (4 = 0, 6 = 1, 8–11 = 2, ≥12 = 3) and RAM (8 GB = 1, ≥16 GB = 3)." },
  { id: "R3", rule: "Resolution adjusts the video-memory sub-score: 1440p subtracts 1 and 2160p subtracts 2 (never below 0); below 1080p adds 1 (never above 3)." },
  { id: "R4", rule: "Starting preset: tier 0 = Low, tier 1 = Medium, tier 2 = High, tier 3 = Very High." },
  { id: "R5", rule: "Model / Texture Detail follows raw video memory only: ≤2 GB Low, 3–5 GB Medium, ≥6 GB High." },
  { id: "R6", rule: "Multisampling: tier 0 CMAA2, tier 1 CMAA2, tier 2 2x MSAA, tier 3 4x MSAA." },
  { id: "R7", rule: "FidelityFX Super Resolution stays Disabled (Highest Quality) unless tier is 0, where Quality is suggested as an option." },
  { id: "R8", rule: "Global Shadow Quality: tier 0 Low, tier 1 Medium, tier 2 High, tier 3 High. Dynamic Shadows: All at every tier." },
  { id: "R9", rule: "Shader Detail and Particle Detail: Low at tiers 0–1, High at tiers 2–3. Ambient Occlusion: Disabled, Medium, Medium, High. High Dynamic Range: Performance at tiers 0–1, Quality at tiers 2–3." },
  { id: "R10", rule: "Latency: NVIDIA = Reflex Low Latency Enabled; AMD = Anti-Lag 2 on supported cards; with a variable-refresh display Valve recommends G-Sync + V-Sync + Reflex together." },
];

function vramScore(v: number): number { return v <= 2 ? 0 : v <= 4 ? 1 : v < 8 ? 2 : 3; }
function cpuScore(t: number): number { return t < 6 ? 0 : t < 8 ? 1 : t < 12 ? 2 : 3; }
function ramScore(r: number): number { return r < 16 ? 1 : 3; }

export function adviseHardware(i: HardwareInput): HardwareAdvice {
  const shortfalls: string[] = [];
  if (i.ramGb < VALVE_MINIMUM.ramGb) shortfalls.push(`${i.ramGb} GB RAM is below Valve's minimum of ${VALVE_MINIMUM.ramGb} GB.`);
  if (i.cpuThreads < VALVE_MINIMUM.cpuThreads) shortfalls.push(`${i.cpuThreads} CPU threads is below Valve's minimum of ${VALVE_MINIMUM.cpuThreads} hardware threads.`);
  if (i.vramGb < VALVE_MINIMUM.vramGb) shortfalls.push(`Less than ${VALVE_MINIMUM.vramGb} GB of video memory is below Valve's minimum.`);
  const meetsMinimum = shortfalls.length === 0;

  const resAdj = i.resolution === "1440" ? -1 : i.resolution === "2160" ? -2 : i.resolution === "below1080" ? 1 : 0;
  const v = Math.max(0, Math.min(3, vramScore(i.vramGb) + resAdj));
  const tier = (meetsMinimum ? Math.min(v, cpuScore(i.cpuThreads), ramScore(i.ramGb)) : 0) as 0 | 1 | 2 | 3;
  const preset = (["Low", "Medium", "High", "Very High"] as const)[tier];
  const by = <T,>(a: T, b: T, c: T, d: T): T => [a, b, c, d][tier];

  const settings: SettingAdvice[] = [
    { setting: "Model / Texture Detail", value: i.vramGb <= 2 ? "Low" : i.vramGb < 6 ? "Medium" : "High", reason: "Texture detail is limited by video memory, not by GPU speed. Running out of video memory causes stutter.", rule: "R5" },
    { setting: "Multisampling Anti-Aliasing Mode", value: by("CMAA2", "CMAA2", "2x MSAA", "4x MSAA"), reason: "MSAA cost grows with resolution and sample count; CMAA2 is the low-cost option that still smooths edges.", rule: "R6" },
    { setting: "FidelityFX Super Resolution", value: tier === 0 ? "Disabled first; try Quality if FPS is too low" : "Disabled (Highest Quality)", reason: "Upscaling softens the image, which makes distant players harder to read. It is a fallback for hardware that cannot hold a playable frame rate at native resolution.", rule: "R7" },
    { setting: "Global Shadow Quality", value: by("Low", "Medium", "High", "High"), reason: "Shadows cost both CPU and GPU time. Quality changes how sharp they are, not whether they exist.", rule: "R8" },
    { setting: "Dynamic Shadows", value: "All", reason: "Shadows cast by players carry gameplay information, so this advisor never trades them away for performance.", rule: "R8" },
    { setting: "Shader Detail", value: by("Low", "Low", "High", "High"), reason: "Controls per-pixel lighting complexity. No gameplay information is lost at Low.", rule: "R9" },
    { setting: "Particle Detail", value: by("Low", "Low", "High", "High"), reason: "Affects smoke, fire and impact effects, which are the heaviest moments of a round.", rule: "R9" },
    { setting: "Ambient Occlusion", value: by("Disabled", "Medium", "Medium", "High"), reason: "Purely cosmetic depth shading with a steady GPU cost.", rule: "R9" },
    { setting: "High Dynamic Range", value: by("Performance", "Performance", "Quality", "Quality"), reason: "Performance is the cheaper of the two HDR rendering modes; Quality is the reference look.", rule: "R9" },
    { setting: "Boost Player Contrast", value: "Enabled", reason: "A visibility aid with a small cost; kept on at every tier.", rule: "R9" },
    { setting: "Refresh Rate", value: `${Math.round(i.refreshHz)} Hz (your display's maximum)`, reason: "CS2 prompts you at startup when the display runs below its maximum refresh rate.", rule: "R10" },
  ];

  const latency: SettingAdvice[] = [];
  if (i.vendor === "nvidia") latency.push({ setting: "NVIDIA Reflex Low Latency", value: "Enabled", reason: "Reduces the render queue so inputs reach the screen sooner. The Boost variant additionally keeps the GPU at high clock speeds, which uses more power; try it only if you are CPU-limited.", rule: "R10" });
  if (i.vendor === "amd") latency.push({ setting: "AMD Anti-Lag 2", value: "Enabled if your card and driver support it", reason: "CS2 added Anti-Lag 2 support on 22 May 2024. It is integrated in the game, unlike driver-level injection tools.", rule: "R10" });
  if (i.vendor === "intel") latency.push({ setting: "Vendor low-latency mode", value: "None listed for Intel in CS2's release notes", reason: "Valve's notes document NVIDIA Reflex and AMD Anti-Lag 2 only. Keep V-Sync off and cap FPS slightly below what you can sustain.", rule: "R10" });
  if (i.vrr && i.vendor === "nvidia") latency.push({ setting: "G-Sync + V-Sync + Reflex", value: "Enable all three together", reason: "Valve's stated recommendation when all are available: it limits FPS to the refresh rate or slightly lower for the smoothest presentation.", rule: "R10" });
  else latency.push({ setting: "Wait for Vertical Sync", value: "Disabled", reason: i.vrr ? "With a variable-refresh display on non-NVIDIA hardware, test both ways; Valve's published recommendation covers the NVIDIA combination specifically." : "Without variable refresh, V-Sync adds input latency whenever FPS dips below the refresh rate.", rule: "R10" });

  const notes: string[] = [];
  if (!meetsMinimum) notes.push("This system is below Valve's published minimum, so no settings combination is expected to give a consistently playable result.");
  if (i.ramGb === 8) notes.push("8 GB is Valve's minimum. Close browsers and launchers before playing so the game is not pushed into the page file.");
  if (i.cpuThreads <= 4 && meetsMinimum) notes.push("With 4 threads the CPU is the likely limit; lowering resolution will change little. Background programs matter more.");
  if (i.refreshHz >= 240 && tier <= 1) notes.push("A high-refresh display with this hardware class: prioritise frame rate over the preset and step individual settings down until FPS stays near the refresh rate.");
  return { meetsMinimum, shortfalls, tier, preset, settings, latency, notes };
}
