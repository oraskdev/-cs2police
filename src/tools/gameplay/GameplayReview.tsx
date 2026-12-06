"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_REVIEWS, REVIEWS_KEY, REVIEW_CATEGORIES, SUGGESTIONS, categoryAverages, chartPoints, emptyRatings, outcome, overall, parseReviews, record, serializeReviews,
  sortReviews, trendSeries, trendSummary, validateReview, weakestCategory, type Ratings, type Review, type ReviewCategoryId,
} from "./review.logic";
import { ConfirmButton, SectionTitle, downloadText, useCompleteOnce } from "./ui";

const SLUG = "cs2-gameplay-review";
const MAPS = ["Ancient", "Anubis", "Dust II", "Inferno", "Mirage", "Nuke", "Overpass", "Train", "Vertigo"];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const W = 640, H = 240, PAD = { l: 34, r: 14, t: 14, b: 30 };

function TrendChart({ list, category }: { list: Review[]; category: ReviewCategoryId | "overall" }) {
  const series = trendSeries(list, category);
  const pts = chartPoints(series, W, H, PAD);
  const name = category === "overall" ? "overall average" : REVIEW_CATEGORIES.find((c) => c.id === category)!.label.toLowerCase();
  const label = `Line chart of your self-rated ${name} across ${series.length} saved reviews, on a scale of 1 to 5. First ${series[0].value.toFixed(1)}, latest ${series[series.length - 1].value.toFixed(1)}.`;
  const y = (v: number) => PAD.t + (1 - (v - 1) / 4) * (H - PAD.t - PAD.b);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((v) => (
        <g key={v}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#24385a" strokeWidth={1} />
          <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#8496b3">{v}</text>
        </g>
      ))}
      {pts.length > 1 && <polyline fill="none" stroke="#6ba6ff" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" points={pts.map((p) => `${p.x},${p.y}`).join(" ")} />}
      {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4.5} fill="#0f1826" stroke="#6ba6ff" strokeWidth={2.5}><title>{`${series[i].date} · ${series[i].map} · ${series[i].value.toFixed(1)}`}</title></circle>)}
      <text x={PAD.l} y={H - 8} fontSize="12" fill="#8496b3">{series[0].date}</text>
      {series.length > 1 && <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize="12" fill="#8496b3">{series[series.length - 1].date}</text>}
    </svg>
  );
}

export default function GameplayReview() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [date, setDate] = useState("");
  const [map, setMap] = useState("");
  const [startSide, setStartSide] = useState<"T" | "CT">("CT");
  const [scoreFor, setScoreFor] = useState("");
  const [scoreAgainst, setScoreAgainst] = useState("");
  const [ratings, setRatings] = useState<Ratings>(emptyRatings(3));
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [chartCat, setChartCat] = useState<ReviewCategoryId | "overall">("overall");
  const importInput = useRef<HTMLInputElement>(null);
  const complete = useCompleteOnce(SLUG);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(REVIEWS_KEY);
      if (raw) { const r = parseReviews(raw); if (r.ok) setReviews(r.reviews); }
    } catch {}
    setDate(today());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { window.localStorage.setItem(REVIEWS_KEY, serializeReviews(reviews)); } catch {}
  }, [reviews, loaded]);

  const sorted = useMemo(() => sortReviews(reviews), [reviews]);
  const avg = useMemo(() => categoryAverages(reviews), [reviews]);
  const weakest = useMemo(() => weakestCategory(reviews), [reviews]);
  const trend = useMemo(() => trendSummary(trendSeries(reviews, chartCat)), [reviews, chartCat]);
  const rec = record(reviews);

  function save() {
    if (reviews.length >= MAX_REVIEWS) { setErrors([`The journal is full (${MAX_REVIEWS} reviews). Export it, then delete old entries.`]); return; }
    const id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const v = validateReview({ date, map, startSide, scoreFor: scoreFor === "" ? null : Number(scoreFor), scoreAgainst: scoreAgainst === "" ? null : Number(scoreAgainst), ratings, notes }, id);
    if (!v.ok) { setErrors(v.errors); setStatus(""); return; }
    setReviews((r) => [...r, v.review]);
    setErrors([]);
    setStatus(`Review saved for ${v.review.map} on ${v.review.date}.`);
    setScoreFor(""); setScoreAgainst(""); setNotes(""); setRatings(emptyRatings(3));
    complete();
  }
  async function onImport(f: File | undefined) {
    if (!f) return;
    try {
      const r = parseReviews(await f.slice(0, 4 * 1024 * 1024).text());
      if (!r.ok) { setErrors([`Import failed: ${r.error}`]); return; }
      setReviews(r.reviews);
      setErrors([]);
      setStatus(`Imported ${r.reviews.length} reviews${r.skipped ? `, skipped ${r.skipped} invalid` : ""}.`);
    } catch { setErrors(["Import failed: the file could not be read."]); }
    if (importInput.current) importInput.current.value = "";
  }

  return (
    <div>
      <p className="rounded-xl border border-line bg-ink-2 p-4 text-sm text-mute">
        <span className="badge badge-warn mr-2">Self-assessment</span>
        This is a private journal of your own ratings. Nothing is measured from your matches or demos, so the trends show how you judged yourself, not objective performance.
      </p>

      <SectionTitle>Log a match</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="rv-date">Date</label>
          <input id="rv-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="rv-map">Map</label>
          <input id="rv-map" className="input" list="rv-maps" value={map} maxLength={40} onChange={(e) => setMap(e.target.value)} placeholder="Mirage" autoComplete="off" />
          <datalist id="rv-maps">{MAPS.map((m) => <option key={m} value={m} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="rv-side">Started on</label>
          <select id="rv-side" className="select" value={startSide} onChange={(e) => setStartSide(e.target.value as "T" | "CT")}>
            <option value="CT">CT side</option>
            <option value="T">T side</option>
          </select>
        </div>
        <fieldset className="min-w-0">
          <legend className="label">Score (yours – theirs)</legend>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="rv-for">Rounds your team won</label>
            <input id="rv-for" className="input mono" type="number" inputMode="numeric" min={0} max={99} value={scoreFor} onChange={(e) => setScoreFor(e.target.value)} placeholder="13" />
            <span aria-hidden="true" className="text-dim">–</span>
            <label className="sr-only" htmlFor="rv-against">Rounds the opponents won</label>
            <input id="rv-against" className="input mono" type="number" inputMode="numeric" min={0} max={99} value={scoreAgainst} onChange={(e) => setScoreAgainst(e.target.value)} placeholder="9" />
          </div>
        </fieldset>
      </div>

      <div className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {REVIEW_CATEGORIES.map((c) => (
          <div key={c.id}>
            <label className="label" htmlFor={`rv-${c.id}`}>{c.label}: <span className="mono text-silver">{ratings[c.id]}</span> / 5</label>
            <input id={`rv-${c.id}`} type="range" min={1} max={5} step={1} value={ratings[c.id]} onChange={(e) => setRatings((r) => ({ ...r, [c.id]: Number(e.target.value) }))} className="h-11 w-full accent-[#428dff]" aria-describedby={`rv-${c.id}-hint`} />
            <p id={`rv-${c.id}-hint`} className="hint !mt-0">{c.prompt} 1 = poor, 5 = excellent.</p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <label className="label" htmlFor="rv-notes">Round notes</label>
        <textarea id="rv-notes" className="textarea" rows={4} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={"R4: forced with a Deagle while the team saved.\nR9: smoke for A main landed short."} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={save}>Save review</button>
        <p className="text-sm text-mute" role="status" aria-live="polite">{status}</p>
      </div>
      {errors.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm text-danger" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}

      <SectionTitle>Trends</SectionTitle>
      <div aria-live="polite">
        {!avg || !weakest ? <p className="text-sm text-dim">Save your first review to see averages. A trend needs at least two; the comparison of recent and earlier matches needs six.</p> : (
          <>
            <p className="text-sm text-mute">{reviews.length} {reviews.length === 1 ? "review" : "reviews"} · {rec.wins} won, {rec.losses} lost, {rec.draws} drawn</p>
            <div className="mt-3 rounded-xl border border-line bg-ink-2 p-4">
              <p className="eyebrow">Lowest self-rating</p>
              <p className="mt-1 text-lg font-semibold text-silver">{weakest.label} <span className="mono text-base text-mute">{weakest.average.toFixed(2)} / 5</span></p>
              {weakest.tiedWith.length > 0 && <p className="text-sm text-mute">Tied with {weakest.tiedWith.map((id) => REVIEW_CATEGORIES.find((c) => c.id === id)!.label.toLowerCase()).join(", ")}.</p>}
              <p className="mt-2 text-sm text-mute">{SUGGESTIONS[weakest.id].text}</p>
              <p className="mt-3 flex flex-wrap gap-2">{SUGGESTIONS[weakest.id].links.map((l) => <Link key={l.slug} className="btn btn-ghost btn-sm" href={`/${l.slug}`}>{l.label}</Link>)}</p>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_14rem] sm:items-end">
              <p className="text-sm text-mute">
                {trend ? `Last 3 reviews average ${trend.recent.toFixed(2)}, the 3 before ${trend.earlier.toFixed(2)}: ${trend.direction === "flat" ? "about the same" : trend.direction === "up" ? `up ${trend.change.toFixed(2)}` : `down ${Math.abs(trend.change).toFixed(2)}`}.` : "Six reviews are needed before recent and earlier matches are compared."}
              </p>
              <div>
                <label className="label" htmlFor="rv-chart">Chart</label>
                <select id="rv-chart" className="select" value={chartCat} onChange={(e) => setChartCat(e.target.value as ReviewCategoryId | "overall")}>
                  <option value="overall">Overall average</option>
                  {REVIEW_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-line bg-ink-2 p-3"><TrendChart list={reviews} category={chartCat} /></div>

            <div className="table-wrap mt-4">
              <table className="table">
                <caption className="sr-only">Average self-rating per category across all saved reviews</caption>
                <thead><tr><th scope="col">Category</th><th scope="col">Average</th><th scope="col">Latest</th></tr></thead>
                <tbody>
                  {REVIEW_CATEGORIES.map((c) => (
                    <tr key={c.id}><td>{c.label}{c.id === weakest.id && <span className="badge badge-warn ml-2">Lowest</span>}</td><td className="mono font-semibold text-silver">{avg[c.id].toFixed(2)}</td><td className="mono">{sorted[sorted.length - 1].ratings[c.id]}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <SectionTitle>Saved reviews ({sorted.length})</SectionTitle>
      {sorted.length === 0 ? <p className="text-sm text-dim">Nothing saved yet.</p> : (
        <ul className="grid gap-3">
          {[...sorted].reverse().map((r) => {
            const o = outcome(r);
            return (
              <li key={r.id} className="rounded-xl border border-line bg-ink-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${o === "win" ? "badge-ok" : o === "loss" ? "badge-danger" : "badge-blue"}`}>{o === "win" ? "Won" : o === "loss" ? "Lost" : "Draw"}</span>
                  <span className="font-semibold text-silver">{r.map}</span>
                  <span className="mono text-sm text-mute">{r.scoreFor}–{r.scoreAgainst} · {r.date} · started {r.startSide} · avg {overall(r).toFixed(1)}</span>
                </div>
                <p className="mt-2 text-xs text-dim">{REVIEW_CATEGORIES.map((c) => `${c.label} ${r.ratings[c.id]}`).join(" · ")}</p>
                {r.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-mute">{r.notes}</p>}
                <button type="button" className="btn btn-ghost btn-sm mt-3" aria-label={`Delete review of ${r.map} on ${r.date}`} onClick={() => setReviews((list) => list.filter((x) => x.id !== r.id))}>Delete</button>
              </li>
            );
          })}
        </ul>
      )}

      <SectionTitle>Your data</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" disabled={sorted.length === 0} onClick={() => downloadText("cs2-gameplay-reviews.json", serializeReviews(reviews))}>Export JSON</button>
        <input ref={importInput} id="rv-import" type="file" accept="application/json,.json" className="peer sr-only" onChange={(e) => void onImport(e.target.files?.[0])} />
        <label className="btn btn-ghost btn-sm peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-2" htmlFor="rv-import">Import JSON</label>
        <ConfirmButton label="Delete all reviews" confirmLabel="Click again to delete everything" onConfirm={() => { setReviews([]); setStatus("All reviews deleted."); }} />
      </div>
      <p className="hint">Stored only in this browser’s localStorage ({REVIEWS_KEY}). Importing replaces the current journal. Clearing your browser data removes it, so export a copy if you want to keep it.</p>
    </div>
  );
}
