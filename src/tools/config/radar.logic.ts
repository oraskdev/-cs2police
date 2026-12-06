/** Radar settings builder logic. Ranges/defaults: GameTracking-CS2 convar dump, reviewed 2026-12-06. */
import { clamp, cvarLine, snap, type CvarSpec } from "./cfg.logic";

export type RadarState = {
  scale: number; alternateScale: number; dynamicScale: boolean;
  alwaysCentered: boolean; rotate: boolean; iconScaleMin: number;
  squareWithScoreboard: boolean; squareAlways: boolean; hudScale: number;
  backgroundAlpha: number; mapAdditive: boolean; blurBackground: boolean;
};

export const RADAR_SPECS = {
  scale: { name: "cl_radar_scale", label: "Radar map zoom", min: 0.25, max: 1, step: 0.05, def: 0.7, help: "How zoomed-in the map is inside the radar. Lower values show more of the map." },
  alternateScale: { name: "cl_radar_scale_alternate", label: "Alternate zoom", min: 0.25, max: 1, step: 0.05, def: 1, help: "Second zoom level used by the Toggle Radar Zoom key (toggleradarscale)." },
  iconScaleMin: { name: "cl_radar_icon_scale_min", label: "Minimum icon size", min: 0.4, max: 1.25, step: 0.05, def: 0.6, help: "Icons shrink as you zoom out; this is the smallest they may get." },
  hudScale: { name: "cl_hud_radar_scale", label: "Radar HUD size", min: 0.8, max: 1.3, step: 0.05, def: 1, help: "Size of the whole radar panel on your HUD." },
  backgroundAlpha: { name: "cl_hud_radar_background_alpha", label: "Background opacity", min: 0, max: 1, step: 0.05, def: 0.627, help: "Opacity of the panel behind the radar map." },
} satisfies Record<string, CvarSpec>;

export const DEFAULT_RADAR: RadarState = {
  scale: 0.7, alternateScale: 1, dynamicScale: false, alwaysCentered: true, rotate: true, iconScaleMin: 0.6,
  squareWithScoreboard: true, squareAlways: false, hudScale: 1, backgroundAlpha: 0.627, mapAdditive: true, blurBackground: true,
};

export const RADAR_PRESETS: { id: string; name: string; note: string; state: RadarState }[] = [
  { id: "default", name: "CS2 default", note: "Values of a fresh install.", state: DEFAULT_RADAR },
  { id: "overview", name: "Whole-map overview", note: "Zoomed out, not centred on you, so most of the map stays visible.", state: { ...DEFAULT_RADAR, scale: 0.35, alwaysCentered: false, iconScaleMin: 0.6, hudScale: 1.15 } },
  { id: "fixed-north", name: "Fixed orientation", note: "Map never rotates; your arrow turns instead.", state: { ...DEFAULT_RADAR, rotate: false, scale: 0.4, alwaysCentered: false } },
];

export function normalizeRadar(s: RadarState): RadarState {
  return {
    ...s,
    scale: snap(s.scale, RADAR_SPECS.scale), alternateScale: snap(s.alternateScale, RADAR_SPECS.alternateScale),
    iconScaleMin: snap(s.iconScaleMin, RADAR_SPECS.iconScaleMin), hudScale: snap(s.hudScale, RADAR_SPECS.hudScale),
    backgroundAlpha: clamp(Number(s.backgroundAlpha.toFixed(3)), 0, 1),
  };
}

export function radarCommands(s: RadarState): string[] {
  const n = normalizeRadar(s);
  return [
    cvarLine("cl_radar_scale", n.scale), cvarLine("cl_radar_scale_alternate", n.alternateScale), cvarLine("cl_radar_scale_dynamic", n.dynamicScale),
    cvarLine("cl_radar_always_centered", n.alwaysCentered), cvarLine("cl_radar_rotate", n.rotate), cvarLine("cl_radar_icon_scale_min", n.iconScaleMin),
    cvarLine("cl_radar_square_with_scoreboard", n.squareWithScoreboard), cvarLine("cl_radar_square_always", n.squareAlways),
    cvarLine("cl_hud_radar_scale", n.hudScale), cvarLine("cl_hud_radar_background_alpha", n.backgroundAlpha),
    cvarLine("cl_hud_radar_map_additive", n.mapAdditive), cvarLine("cl_hud_radar_blur_background", n.blurBackground),
  ];
}

export type RadarPreview = {
  /** Radar panel size in px inside a 240×240 frame. */
  panel: number; square: boolean;
  /** Map zoom factor, translation of the map so the player lands where the game would place them, and map rotation in degrees. */
  mapZoom: number; mapOffsetX: number; mapOffsetY: number; mapRotation: number;
  /** Player arrow rotation (degrees) and where the arrow sits relative to the panel centre. */
  arrowRotation: number; arrowX: number; arrowY: number;
  iconScale: number; backgroundAlpha: number;
};

/**
 * Schematic model of how the settings move things around. `player` is a position on a 100×100 abstract map
 * (0–100) and `heading` the view direction in degrees (0 = up/north, clockwise).
 */
export function radarPreview(s: RadarState, player: { x: number; y: number }, heading: number, scoreboardOpen = false): RadarPreview {
  const n = normalizeRadar(s);
  const square = n.squareAlways || (n.squareWithScoreboard && scoreboardOpen);
  const panel = Math.round(150 * n.hudScale);
  // At scale 1 roughly a third of the abstract map fits; at 0.25 the whole map does.
  const mapZoom = Number((n.scale * 4 * (panel / 100) * 0.62).toFixed(4));
  const dx = (player.x - 50) * mapZoom;
  const dy = (player.y - 50) * mapZoom;
  let arrowX = 0, arrowY = 0, mapOffsetX = -dx, mapOffsetY = -dy;
  if (!n.alwaysCentered) {
    // "Maximally used": the map only scrolls as far as needed to keep the player inside the panel.
    const mapHalf = 50 * mapZoom;
    const slack = Math.max(0, mapHalf - panel / 2);
    mapOffsetX = clamp(-dx, -slack, slack);
    mapOffsetY = clamp(-dy, -slack, slack);
    arrowX = dx + mapOffsetX;
    arrowY = dy + mapOffsetY;
  }
  return {
    panel, square, mapZoom,
    mapOffsetX: Number(mapOffsetX.toFixed(2)), mapOffsetY: Number(mapOffsetY.toFixed(2)),
    mapRotation: n.rotate ? -heading : 0,
    arrowRotation: n.rotate ? 0 : heading,
    arrowX: Number(arrowX.toFixed(2)), arrowY: Number(arrowY.toFixed(2)),
    iconScale: Number(Math.max(n.iconScaleMin, n.scale).toFixed(3)),
    backgroundAlpha: n.backgroundAlpha,
  };
}
