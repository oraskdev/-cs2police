"use client";
import { useId, useState } from "react";
import { STYLE_NAMES, previewGeometry, type Crosshair } from "./crosshair.logic";
import { Pills, Stage } from "./ui";

const BACKDROPS = {
  dark: { label: "Dark", stops: ["#111723", "#252e3f"] },
  light: { label: "Light", stops: ["#eef1f5", "#c5ccd6"] },
  sand: { label: "Sand", stops: ["#dcc79f", "#b3945f"] },
  grass: { label: "Grass", stops: ["#6a9a4c", "#375f29"] },
  sky: { label: "Sky", stops: ["#a9d0f5", "#5a94d1"] },
  split: { label: "Split", stops: ["#111723", "#eef1f5"] },
} as const;
type Backdrop = keyof typeof BACKDROPS;
type Zoom = "auto" | "1" | "2" | "4" | "8";

function arcPath(r: number, from: number, to: number): string {
  const p = (deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(r * Math.cos(a)).toFixed(3)} ${(r * Math.sin(a)).toFixed(3)}`; };
  if (to - from >= 360) return `M ${p(0)} A ${r} ${r} 0 1 1 ${p(180)} A ${r} ${r} 0 1 1 ${p(360)}`;
  return `M ${p(from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
}

/** Original schematic preview: neutral gradient backdrops, no game imagery. */
export default function CrosshairPreview({ crosshair }: { crosshair: Crosshair }) {
  const uid = useId().replace(/:/g, "");
  const [bg, setBg] = useState<Backdrop>("dark");
  const [zoom, setZoom] = useState<Zoom>("auto");
  const g = previewGeometry(crosshair);
  const auto = [8, 4, 2, 1].find((z) => g.extent * z <= 78) ?? 1;
  const z = zoom === "auto" ? auto : Number(zoom);
  const w = 320 / z, h = 180 / z;
  const fill = `rgba(${crosshair.red},${crosshair.green},${crosshair.blue},${(crosshair.alpha / 255).toFixed(3)})`;
  const outline = `rgba(${crosshair.outlineRed},${crosshair.outlineGreen},${crosshair.outlineBlue},${(crosshair.outlineAlpha / 255).toFixed(3)})`;
  const b = BACKDROPS[bg];
  const label = `Crosshair preview: ${STYLE_NAMES[crosshair.style] ?? "unknown style"}, length ${crosshair.length} pixels, thickness ${crosshair.thickness} pixels, gap ${crosshair.gap} pixels, colour red ${crosshair.red} green ${crosshair.green} blue ${crosshair.blue}, ${crosshair.centerDot ? "with" : "without"} centre dot, on a ${b.label.toLowerCase()} background at ${z} times zoom.`;
  return (
    <div className="min-w-0">
      <Stage caption={g.schematic
        ? "Schematic: Valve has not published the exact geometry of circle, quad and square styles, so this shows colour, thickness and approximate size only. Dynamic styles are shown at rest."
        : `Drawn from your pixel values at ${z}× zoom (1 preview pixel = 1 authored pixel at ${crosshair.screenHeight}p). Dynamic styles are shown at rest.`}>
        <svg role="img" aria-label={label} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} className="block aspect-video w-full" shapeRendering="crispEdges" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2={bg === "split" ? "1" : "0"} y2={bg === "split" ? "0" : "1"}>
              <stop offset={bg === "split" ? "0.5" : "0"} stopColor={b.stops[0]} />
              <stop offset={bg === "split" ? "0.5" : "1"} stopColor={b.stops[1]} />
            </linearGradient>
          </defs>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={`url(#${uid}-bg)`} />
          {crosshair.outlineMode > 0 && g.arcs.map((a, i) => <path key={`o${i}`} d={arcPath(a.r, a.from, a.to)} fill="none" stroke={outline} strokeWidth={a.width + 2} shapeRendering="geometricPrecision" />)}
          {g.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.role === "fill" ? fill : outline} />)}
          {g.arcs.map((a, i) => <path key={`a${i}`} d={arcPath(a.r, a.from, a.to)} fill="none" stroke={fill} strokeWidth={a.width} shapeRendering="geometricPrecision" />)}
        </svg>
      </Stage>
      <div className="mt-3 grid gap-3">
        <div><p className="label">Background</p><Pills label="Preview background" value={bg} onChange={setBg} options={(Object.keys(BACKDROPS) as Backdrop[]).map((k) => ({ value: k, label: BACKDROPS[k].label }))} /></div>
        <div><p className="label">Zoom</p><Pills label="Preview zoom" value={zoom} onChange={setZoom} options={[{ value: "auto", label: `Auto (${auto}×)` }, { value: "1", label: "1×" }, { value: "2", label: "2×" }, { value: "4", label: "4×" }, { value: "8", label: "8×" }]} /></div>
      </div>
    </div>
  );
}
