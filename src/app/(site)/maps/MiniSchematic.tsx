import { VIEWBOX, type GameMap } from "@/content/maps";

/** Decorative thumbnail of a map's schematic for index cards. The full, labelled version is on the map page. */
export function MiniSchematic({ map }: { map: GameMap }) {
  return (
    <svg viewBox={`0 0 ${VIEWBOX.w} ${VIEWBOX.h - 55}`} className="h-full w-full" aria-hidden="true" focusable="false">
      {map.callouts.map((c) => {
        const site = c.id === "a-site" || c.id === "b-site";
        const spawn = c.id === "t-spawn" || c.id === "ct-spawn";
        return <rect key={c.id} x={c.x} y={c.y} width={c.w} height={c.h} rx="8" fill={site ? "rgba(66,141,255,.55)" : spawn ? "rgba(230,237,247,.18)" : "#1a2c47"} stroke={site ? "#6ba6ff" : "#33507d"} strokeWidth="2" />;
      })}
    </svg>
  );
}
