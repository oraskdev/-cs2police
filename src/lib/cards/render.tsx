import { ImageResponse } from "next/og";
import { previewGeometry, type Crosshair } from "@/tools/config/crosshair.logic";
import { CARD_SIZE, sanitizeCard, type CardData } from "./types";

/** Brand palette (navy / panel / blue / silver). */
const C = { navy: "#0B111B", panel: "#142238", line: "#24385A", blue: "#428DFF", silver: "#E6EDF7", mute: "#A3B3CC" };

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <path d="M32 3 56 11v19c0 15.5-9.6 26-24 31C17.6 56 8 45.5 8 30V11Z" fill={C.navy} stroke={C.blue} strokeWidth="3" />
      <circle cx="32" cy="30" r="11" fill="none" stroke={C.silver} strokeWidth="2.5" />
      <path d="M32 13v9M32 38v9M15 30h9M40 30h9" stroke={C.silver} strokeWidth="2.5" />
      <path d="m27 30 3.6 3.6L37.5 26.5" fill="none" stroke={C.blue} strokeWidth="3" />
    </svg>
  );
}

function arcPath(r: number, from: number, to: number): string {
  const p = (deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(r * Math.cos(a)).toFixed(3)} ${(r * Math.sin(a)).toFixed(3)}`; };
  if (to - from >= 360) return `M ${p(0)} A ${r} ${r} 0 1 1 ${p(180)} A ${r} ${r} 0 1 1 ${p(360)}`;
  return `M ${p(from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
}

/** The same geometry as the crosshair tools' preview, drawn on a neutral dark backdrop. */
function CrosshairArt({ c, size }: { c: Crosshair; size: number }) {
  const g = previewGeometry(c);
  const zoom = [8, 6, 4, 3, 2, 1].find((z) => g.extent * z * 2 <= size * 0.8) ?? 1;
  const half = size / zoom / 2;
  const fill = `rgba(${c.red},${c.green},${c.blue},${(c.alpha / 255).toFixed(3)})`;
  const outline = `rgba(${c.outlineRed},${c.outlineGreen},${c.outlineBlue},${(c.outlineAlpha / 255).toFixed(3)})`;
  return (
    <svg width={size} height={size} viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`}>
      <rect x={-half} y={-half} width={half * 2} height={half * 2} fill="#1a2232" />
      {c.outlineMode > 0 && g.arcs.map((a, i) => <path key={`o${i}`} d={arcPath(a.r, a.from, a.to)} fill="none" stroke={outline} strokeWidth={a.width + 2} />)}
      {g.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.role === "fill" ? fill : outline} />)}
      {g.arcs.map((a, i) => <path key={`a${i}`} d={arcPath(a.r, a.from, a.to)} fill="none" stroke={fill} strokeWidth={a.width} />)}
    </svg>
  );
}

export function CardView({ data }: { data: CardData }) {
  const d = sanitizeCard(data);
  const max = Math.max(1, ...(d.bars ?? []).map((b) => b.value));
  const side = d.crosshair || (d.bars && d.bars.length > 0);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.navy, padding: 56, fontFamily: "sans-serif", color: C.silver, backgroundImage: "radial-gradient(900px 500px at 95% -10%, rgba(66,141,255,.30), transparent 60%)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark size={52} />
          <div style={{ display: "flex", fontSize: 30, fontWeight: 800, letterSpacing: -0.5 }}>CS2<span style={{ color: C.blue }}>POLICE</span></div>
        </div>
        <div style={{ display: "flex", fontSize: 22, color: C.blue, letterSpacing: 3, textTransform: "uppercase" }}>{d.eyebrow}</div>
      </div>

      <div style={{ display: "flex", flex: 1, marginTop: 28, gap: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", fontSize: d.title.length > 40 ? 48 : 60, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1.5 }}>{d.title}</div>
          {d.owner ? <div style={{ display: "flex", marginTop: 10, fontSize: 24, color: C.mute }}>{`by ${d.owner}`}</div> : null}
          {d.stats.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 26 }}>
              {d.stats.map((s) => (
                <div key={s.label} style={{ display: "flex", flexDirection: "column", background: C.panel, border: `2px solid ${C.line}`, borderRadius: 16, padding: "14px 20px", minWidth: 180 }}>
                  <div style={{ display: "flex", fontSize: 20, color: C.mute }}>{s.label}</div>
                  <div style={{ display: "flex", fontSize: 38, fontWeight: 800, marginTop: 4 }}>{s.value}</div>
                </div>
              ))}
            </div>
          )}
          {d.lines && d.lines.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 22, background: "rgba(0,0,0,.28)", borderRadius: 12, padding: "12px 18px" }}>
              {d.lines.map((l, i) => <div key={i} style={{ display: "flex", fontSize: 22, fontFamily: "monospace", color: C.silver }}>{l}</div>)}
            </div>
          )}
        </div>
        {side && (
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", width: 340 }}>
            {d.crosshair ? <div style={{ display: "flex", borderRadius: 20, overflow: "hidden", border: `2px solid ${C.line}` }}><CrosshairArt c={d.crosshair} size={300} /></div> : null}
            {!d.crosshair && d.bars ? (
              <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 260, width: 340 }}>
                {d.bars.map((b, i) => (
                  <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", flex: 1, height: 260 }}>
                    <div style={{ display: "flex", fontSize: 16, color: C.mute }}>{String(b.value)}</div>
                    <div style={{ display: "flex", width: "100%", height: Math.max(4, Math.round((b.value / max) * 200)), background: C.blue, borderRadius: 6, marginTop: 4 }} />
                    <div style={{ display: "flex", fontSize: 14, color: C.mute, marginTop: 6 }}>{b.label}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `2px solid ${C.line}`, paddingTop: 18, fontSize: 20, color: C.mute }}>
        <div style={{ display: "flex" }}>{[d.source, d.steamId ? `SteamID ${d.steamId}` : null, d.footnote].filter(Boolean).join(" · ")}</div>
        <div style={{ display: "flex" }}>cs2police.com</div>
      </div>
    </div>
  );
}

/** A 1200×630 PNG of a card. */
export function cardImage(data: CardData, cacheControl: string): ImageResponse {
  return new ImageResponse(<CardView data={data} />, {
    ...CARD_SIZE,
    headers: { "Cache-Control": cacheControl, "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" },
  });
}
