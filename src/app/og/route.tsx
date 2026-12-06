import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

/** Unique social preview per page, generated from the page title. Original artwork only. */
export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get("title") ?? "Play Fair. Fight Cheaters.").slice(0, 110);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0B111B", padding: 64, fontFamily: "sans-serif", backgroundImage: "radial-gradient(900px 500px at 90% -10%, rgba(66,141,255,.35), transparent 60%)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="76" height="76" viewBox="0 0 64 64">
            <path d="M32 3 56 11v19c0 15.5-9.6 26-24 31C17.6 56 8 45.5 8 30V11Z" fill="#0B111B" stroke="#428DFF" strokeWidth="3" />
            <circle cx="32" cy="30" r="11" fill="none" stroke="#E6EDF7" strokeWidth="2.5" />
            <path d="M32 13v9M32 38v9M15 30h9M40 30h9" stroke="#E6EDF7" strokeWidth="2.5" />
            <path d="m27 30 3.6 3.6L37.5 26.5" fill="none" stroke="#428DFF" strokeWidth="3" />
          </svg>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 800, color: "#E6EDF7", letterSpacing: -1 }}>CS2<span style={{ color: "#428DFF" }}>POLICE</span></div>
        </div>
        <div style={{ display: "flex", fontSize: title.length > 60 ? 58 : 72, fontWeight: 800, color: "#E6EDF7", lineHeight: 1.08, letterSpacing: -2, maxWidth: 1040 }}>{title}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "2px solid #24385A", paddingTop: 24 }}>
          <div style={{ display: "flex", fontSize: 28, color: "#428DFF", letterSpacing: 4 }}>PLAY FAIR. FIGHT CHEATERS.</div>
          <div style={{ display: "flex", fontSize: 24, color: "#A3B3CC" }}>cs2police.com · independent community service</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
  );
}
