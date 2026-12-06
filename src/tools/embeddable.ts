/**
 * Tools that may be embedded on other websites (iframe at /embed/<slug>).
 *
 * The list is explicit on purpose. A tool belongs here only when it is a pure client-side calculator,
 * builder or reference: no Steam lookup, no account data, no report assistant, no inventory, no FACEIT,
 * no server request of any kind. Tools whose whole point is a private journal kept in browser storage
 * (demo bookmarks, gameplay review, aim accuracy tracker) are left out: browser storage inside a
 * third-party frame is partitioned or blocked, so the data would not persist for the visitor.
 *
 * `height` is the suggested iframe height in pixels for a column about 700px wide; `widget.js` resizes the
 * frame automatically, the plain iframe snippet uses this value.
 */
export const EMBEDDABLE_TOOLS: { slug: string; height: number }[] = [
  // Steam (pure conversion only)
  { slug: "steamid-converter", height: 480 },
  // Sensitivity and display maths
  { slug: "cs2-sensitivity-converter", height: 560 },
  { slug: "valorant-to-cs2-sensitivity", height: 520 },
  { slug: "fortnite-to-cs2-sensitivity", height: 520 },
  { slug: "pubg-to-cs2-sensitivity", height: 520 },
  { slug: "overwatch-to-cs2-sensitivity", height: 520 },
  { slug: "apex-to-cs2-sensitivity", height: 520 },
  { slug: "edpi-calculator", height: 440 },
  { slug: "cm-360-calculator", height: 480 },
  { slug: "mouse-dpi-converter", height: 460 },
  { slug: "cs2-zoom-sensitivity-calculator", height: 560 },
  { slug: "cs2-resolution-calculator", height: 600 },
  { slug: "cs2-stretched-resolution-calculator", height: 600 },
  { slug: "cs2-frame-time-calculator", height: 440 },
  // Config builders
  { slug: "cs2-crosshair-generator", height: 900 },
  { slug: "cs2-crosshair-code-decoder", height: 640 },
  { slug: "cs2-viewmodel-generator", height: 760 },
  { slug: "cs2-autoexec-generator", height: 900 },
  { slug: "cs2-keybind-generator", height: 860 },
  { slug: "cs2-buy-binds-generator", height: 860 },
  { slug: "cs2-practice-config-generator", height: 820 },
  { slug: "cs2-launch-options", height: 760 },
  { slug: "cs2-radar-settings", height: 760 },
  { slug: "cs2-audio-settings", height: 760 },
  { slug: "cs2-fps-optimizer", height: 820 },
  { slug: "cs2-hardware-settings-advisor", height: 820 },
  { slug: "cs2-config-diff", height: 760 },
  // Gameplay calculators, references and practice
  { slug: "cs2-economy-calculator", height: 760 },
  { slug: "cs2-buy-round-planner", height: 820 },
  { slug: "cs2-round-timers", height: 640 },
  { slug: "cs2-float-calculator", height: 560 },
  { slug: "cs2-error-code-finder", height: 640 },
  { slug: "cs2-demo-metadata-parser", height: 600 },
  { slug: "reaction-time-test", height: 620 },
  { slug: "cs2-aim-trainer", height: 760 },
  { slug: "cs2-map-callouts", height: 820 },
  { slug: "cs2-callout-trainer", height: 760 },
  { slug: "cs2-console-commands", height: 820 },
];

export const EMBEDDABLE: string[] = EMBEDDABLE_TOOLS.map((t) => t.slug);
const HEIGHTS = new Map(EMBEDDABLE_TOOLS.map((t) => [t.slug, t.height]));

export function isEmbeddable(slug: string): boolean {
  return HEIGHTS.has(slug);
}

export function embedHeight(slug: string): number {
  return HEIGHTS.get(slug) ?? 560;
}
