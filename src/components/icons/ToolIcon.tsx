import type { CSSProperties, ReactElement } from "react";
import { DEPARTMENT_COLOR, type DepartmentSlug } from "@/tools/types";
import { DEPARTMENT_GLYPHS, TOOL_GLYPHS, type Glyph } from "./glyphs";

const TINT = { fill: "currentColor", fillOpacity: 0.2, stroke: "none" } as const;
const SOLID = { fill: "currentColor", stroke: "none" } as const;

/** Turns one compact shape string (see glyphs.ts) into an SVG element. */
function shape(spec: string, key: number): ReactElement {
  let s = spec;
  let paint: Record<string, unknown> = {};
  if (s[0] === "~") { paint = TINT; s = s.slice(1); }
  else if (s[0] === "*") { paint = SOLID; s = s.slice(1); }
  else if (s[0] === "-") { paint = { strokeDasharray: "2 2.6" }; s = s.slice(1); }
  const kind = s[0];
  const body = s.slice(2);
  if (kind === "p") return <path key={key} d={body} {...paint} />;
  const n = body.split(/\s+/);
  if (kind === "c") return <circle key={key} cx={n[0]} cy={n[1]} r={n[2]} {...paint} />;
  if (kind === "e") return <ellipse key={key} cx={n[0]} cy={n[1]} rx={n[2]} ry={n[3]} {...paint} />;
  return <rect key={key} x={n[0]} y={n[1]} width={n[2]} height={n[3]} rx={n[4]} transform={n[5] === "rotate" ? "rotate(-45 12 12)" : undefined} {...paint} />;
}

/** Bare SVG glyph. Decorative: always aria-hidden, so pair it with a visible text label. */
export function GlyphSvg({ glyph, size = 24, className }: { glyph: Glyph; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className} data-icon="">
      {glyph.map(shape)}
    </svg>
  );
}

export function hasToolIcon(slug: string): boolean {
  return Object.prototype.hasOwnProperty.call(TOOL_GLYPHS, slug);
}

/** The tool's own icon; falls back to its department icon if a new tool has not been drawn yet. */
export function ToolIcon({ slug, department, size, className }: { slug: string; department: DepartmentSlug; size?: number; className?: string }) {
  return <GlyphSvg glyph={TOOL_GLYPHS[slug] ?? DEPARTMENT_GLYPHS[department]} size={size} className={className} />;
}

export function DepartmentIcon({ department, size, className }: { department: DepartmentSlug; size?: number; className?: string }) {
  return <GlyphSvg glyph={DEPARTMENT_GLYPHS[department]} size={size} className={className} />;
}

/** Sets the department accent as a CSS variable for the icon tile and any children that use it. */
export function deptStyle(department: DepartmentSlug): CSSProperties {
  return { "--dept": DEPARTMENT_COLOR[department] } as CSSProperties;
}

/** Rounded tile that frames an icon in its department colour. */
export function IconTile({ department, slug, size = "md" }: { department: DepartmentSlug; slug?: string; size?: "sm" | "md" | "lg" }) {
  const px = size === "lg" ? 30 : size === "sm" ? 20 : 24;
  return (
    <span className={`icon-tile icon-tile-${size}`} style={deptStyle(department)}>
      {slug ? <ToolIcon slug={slug} department={department} size={px} /> : <DepartmentIcon department={department} size={px} />}
    </span>
  );
}
