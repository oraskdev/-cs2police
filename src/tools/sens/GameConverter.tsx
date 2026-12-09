"use client";
import { useState } from "react";
import { CopyButton, NumberField, ResultRow } from "@/components/client-ui";
import { GAMES, SOURCE_GAMES, cm360, cs2Multiplier, edpi, fmt, fromCs2, isPos, roundForGame, sensCommand, toCs2, type GameId } from "./sens.logic";
import { Note, Problem, Segmented, Stat, n, useComplete, useSensValue } from "./shared";
import { useT } from "@/i18n/client";

type Dir = "to" | "from";

function Converter({ slug, fixed }: { slug: string; fixed?: GameId }) {
  const [picked, setPicked] = useState<GameId>(fixed ?? "valorant");
  const t = useT();
  const game = fixed ?? picked;
  const g = GAMES[game];
  const [dir, setDir] = useState<Dir>("to");
  const [dpi, setDpi] = useSensValue("dpi", 800);
  const [gameSens, setGameSens] = useSensValue(game, g.example);
  const [cs2Sens, setCs2Sens] = useSensValue("cs2", 1.5);

  const input = dir === "to" ? n(gameSens) : n(cs2Sens);
  const cs2 = dir === "to" ? toCs2(game, input) : isPos(input) ? input : null;
  const other = dir === "to" ? (isPos(input) ? input : null) : fromCs2(game, input);
  const d = n(dpi);
  const cm = cs2 !== null ? cm360(d, cs2) : null;
  const e = cs2 !== null ? edpi(d, cs2) : null;
  const mult = cs2Multiplier(game);
  const rounded = dir === "from" && other !== null ? roundForGame(game, other, isPos(d) ? d : 800) : null;
  const outOfRange = dir === "from" && other !== null && (other < g.min || other > g.max);
  const ok = cs2 !== null && other !== null;
  const done = useComplete(slug, ok);
  const cmd = cs2 !== null ? sensCommand(cs2) : "";
  const unit = g.unit ?? "";
  const id = `gc-${slug}`;

  let problem = "";
  if (!isPos(input)) problem = t("sens.enterPositive", "Enter a sensitivity greater than 0.");
  else if (dir === "to" && game === "pubg" && input > 100) problem = t("sens.pubgMax", "PUBG's General Sensitivity slider stops at 100.");

  return (
    <div {...done}>
      <div className="grid gap-4 sm:grid-cols-2">
        {!fixed && (
          <div className="min-w-0">
            <label className="label" htmlFor={`${id}-game`}>{t("sens.otherGame", "Other game")}</label>
            <select id={`${id}-game`} className="select" value={game} onChange={(ev) => setPicked(ev.target.value as GameId)}>
              {SOURCE_GAMES.map((s) => <option key={s} value={s}>{s === "cs2" ? t("sens.csgo", "CS:GO (same scale as CS2)") : GAMES[s].name}</option>)}
            </select>
          </div>
        )}
        <div className={`min-w-0 ${fixed ? "sm:col-span-2" : ""}`}>
          <span className="label">{t("sens.direction", "Direction")}</span>
          <Segmented label={t("sens.directionLabel", "Conversion direction")} value={dir} onChange={setDir} options={[{ value: "to", label: `${g.name} → CS2` }, { value: "from", label: `CS2 → ${g.name}` }]} />
        </div>
        {dir === "to" ? (
          <NumberField id={`${id}-sens`} label={`${g.name}: ${g.setting}`} value={gameSens} onChange={setGameSens} min={g.min} max={g.max} suffix={unit || undefined}
            hint={game === "pubg" ? t("sens.hintPubg", "The 1–100 General Sensitivity slider value, not the .ini number.") : game === "fortnite" ? t("sens.hintFortnite", "The X-Axis Sensitivity percentage from the Mouse settings.") : t("sens.hintGame", "The hipfire value from the {game} settings menu.", { game: g.name })} />
        ) : (
          <NumberField id={`${id}-sens`} label={t("sens.cs2", "CS2 sensitivity")} value={cs2Sens} onChange={setCs2Sens} min={0.01} max={100} hint={t("sens.hintCs2", "The value of the sensitivity console command.")} />
        )}
        <NumberField id={`${id}-dpi`} label={t("sens.dpi", "Mouse DPI")} value={dpi} onChange={setDpi} min={50} max={64000} step={50} hint={t("sens.hintDpi", "Used for cm/360 and eDPI. Keep the same DPI in both games.")} />
      </div>

      {problem && <Problem>{problem}</Problem>}

      <div className="mt-6" aria-live="polite">
        {ok && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {dir === "to" ? (
                <Stat accent label={t("sens.cs2", "CS2 sensitivity")} value={fmt(cs2 as number, 3)} sub={t("sens.from", "from {src}", { src: `${g.name} ${fmt(other as number, 3)}${unit}` })} />
              ) : (
                <Stat accent label={t("sens.gameSens", "{game} sensitivity", { game: g.name })} value={`${fmt(other as number, game === "pubg" ? 2 : 3)}${unit}`} sub={t("sens.from", "from {src}", { src: `CS2 ${fmt(cs2 as number, 3)}` })} />
              )}
              <Stat label={t("sens.cm360", "Distance per 360°")} value={cm !== null ? `${fmt(cm, 1)} cm` : "–"} sub={cm !== null ? t("sens.inBoth", "{in} in, identical in both games", { in: fmt(cm / 2.54, 1) }) : t("sens.enterDpi", "Enter your DPI")} />
              <Stat label={t("sens.cs2Edpi", "CS2 eDPI")} value={e !== null ? fmt(e, 0) : "–"} sub={t("sens.edpiFormula", "DPI × CS2 sensitivity")} />
            </div>

            <div className="mt-4">
              {dir === "to" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink p-3">
                  <code className="mono min-w-0 break-all text-silver">{cmd}</code>
                  <CopyButton value={cmd} label={t("sens.copyCommand", "Copy command")} />
                </div>
              ) : rounded && (
                <>
                  <ResultRow label={t("sens.exact", "Exact {game} value", { game: g.name })} value={`${fmt(other as number, 4)}${unit}`} copy={fmt(other as number, 4)} />
                  <ResultRow label={t("sens.rounded", "Rounded to what the {game} menu accepts", { game: g.name })} value={`${fmt(rounded.value, g.decimals)}${unit}`} copy={fmt(rounded.value, g.decimals)} />
                  {rounded.cm !== null && rounded.driftPct !== null && (
                    <ResultRow label={t("sens.afterRounding", "Distance per 360° after rounding")} value={`${fmt(rounded.cm, 1)} cm (${rounded.driftPct >= 0 ? "+" : ""}${fmt(rounded.driftPct, 2)} %)`} />
                  )}
                </>
              )}
              {dir === "to" && <ResultRow label={t("sens.unrounded", "CS2 sensitivity, unrounded")} value={fmt(cs2 as number, 6)} copy={fmt(cs2 as number, 6)} />}
              <ResultRow label={t("sens.formula", "Formula used")} value={
                game === "pubg" ? (dir === "to" ? "10^(PUBG ÷ 50) ÷ 4.95" : "50 × log10(CS2 × 4.95)")
                : mult === 1 ? t("sens.sameYaw", "1 : 1 (same yaw, 0.022)")
                : dir === "to" ? `${g.name} × ${fmt(mult as number, 6)}` : `CS2 ÷ ${fmt(mult as number, 6)}`
              } />
            </div>
            {outOfRange && <Problem>{t("sens.outOfRange", "That result is outside the range the {game} menu accepts ({range}). Change your DPI instead to reach this turn speed.", { game: g.name, range: `${g.min}–${g.max}${unit}` })}</Problem>}
          </>
        )}
      </div>

      <Note>
        {t("sens.note", "This matches the mouse distance for a 360° turn at hipfire, at the same DPI. It does not match field of view, scoped or ADS sensitivity, or how the turn looks on screen.")}
        {game === "pubg" && t("sens.notePubg", " PUBG note: the value is for the General Sensitivity slider with default view settings; PUBG ties turn speed to field of view, so a changed FPP camera FOV can shift it. Confirm with a 360° test in the training mode.")}
        {game === "apex" && t("sens.noteApex", " Apex note: its hipfire turn speed does not change with the FOV setting, so the 1:1 mapping holds at any FOV.")}
      </Note>
    </div>
  );
}

export function SensitivityConverter() { return <Converter slug="cs2-sensitivity-converter" />; }
export function ValorantToCs2() { return <Converter slug="valorant-to-cs2-sensitivity" fixed="valorant" />; }
export function FortniteToCs2() { return <Converter slug="fortnite-to-cs2-sensitivity" fixed="fortnite" />; }
export function PubgToCs2() { return <Converter slug="pubg-to-cs2-sensitivity" fixed="pubg" />; }
export function OverwatchToCs2() { return <Converter slug="overwatch-to-cs2-sensitivity" fixed="overwatch" />; }
export function ApexToCs2() { return <Converter slug="apex-to-cs2-sensitivity" fixed="apex" />; }
