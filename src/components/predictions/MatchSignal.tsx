import type { fixtures } from "@/lib/predictions/fixtures";
import { TeamMark } from "./TeamMark";
import s from "./signal.module.css";

type Match = Awaited<ReturnType<typeof fixtures>>[number];

export function MatchSignal({ game, label, date }: { game: Match; label: string; date: string }) {
  return (
    <a className={s.signal} href={"#match-" + game.id}>
      <svg aria-hidden="true" viewBox="0 0 480 300" fill="none" stroke="currentColor" className={s.scope}>
        <g transform="translate(240 150)">
          <circle r="143" opacity=".17" />
          <circle r="131" strokeDasharray="1 6" strokeWidth="6" opacity=".48" />
          <circle r="105" opacity=".18" />
          <circle r="80" strokeDasharray="3 7" opacity=".5" />
          <g className={s.dial}>
            <circle r="143" strokeWidth="2" strokeDasharray="42 257.5" />
            <circle r="114" strokeDasharray="85 94" opacity=".6" />
            <circle r="54" strokeDasharray="23 62" />
            <circle cx="0" cy="-105" r="3" fill="currentColor" />
          </g>
          <circle r="38" strokeDasharray="45 14.7" fill="#081b32" />
          <path d="M0-94v47M0 47v47M-232 0h176M56 0h176" opacity=".36" strokeDasharray="2 4" />
          {[-1, 1].map((n) => (
            <g key={n} transform={"scale(" + n + " 1)"} stroke={n === 1 ? "#ffb96b" : "#50d5ff"}>
              <path d="M47-12h14l16-16h118l22-22h20M47 12h14l16 16h118l22 22h20" opacity=".55" />
              <path d="M49 0h25m111 0h47M81-100h12l15 15h65m-91 185h10l16-16h65" opacity=".55" />
              <circle cx="217" cy="-50" r="2" />
            </g>
          ))}
        </g>
      </svg>
      <div className={s.status} data-ready={game.available === true}>
        {label}
      </div>
      <div className={s.versus} dir="ltr">
        {game.teams.map((team, i) => (
          <div className={s.side} key={i}>
            <div className={s.shield}>
              <div>
                <TeamMark name={team.name} image={team.image} featured />
              </div>
            </div>
            <bdi>{team.name}</bdi>
          </div>
        ))}
        <strong>VS</strong>
      </div>
      <time dateTime={game.date}>
        <bdi>{date}</bdi>
        {game.format && (
          <>
            {" "}
            · <bdi dir="ltr">{game.format}</bdi>
          </>
        )}
      </time>
    </a>
  );
}
