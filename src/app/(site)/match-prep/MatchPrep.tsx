"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const MAPS = [["ancient", "Ancient"], ["anubis", "Anubis"], ["dust2", "Dust II"], ["inferno", "Inferno"], ["mirage", "Mirage"], ["nuke", "Nuke"], ["overpass", "Overpass"], ["train", "Train"]] as const;
const WARMUP = [
  { id: "reaction", label: "Reaction test, best of 5", href: "/reaction-time-test" },
  { id: "aim", label: "30-second aim session", href: "/cs2-aim-trainer" },
  { id: "recoil", label: "Recoil control drill", href: "/cs2-recoil-control-trainer" },
  { id: "callouts", label: "Callout quiz for the map", href: "/cs2-callout-trainer" },
  { id: "dm", label: "10 minutes deathmatch or a workshop aim map in CS2", href: null },
] as const;
const CHECKS = [
  ["headset", "Headset on, volume set, game audio not muted"],
  ["mic", "Microphone works and push-to-talk is bound"],
  ["hrtf", "Audio settings as you saved them (headphones / EQ profile)"],
  ["mouse", "Mouse pad clean, mouse charged or plugged in"],
  ["hz", "Monitor running at its full refresh rate"],
  ["apps", "Downloads, streams and overlays you do not need are closed"],
  ["power", "PC on a high-performance power plan, laptop plugged in"],
] as const;
const PRACTICE: Record<string, string> = {
  ancient: "Review the mid smokes and the B-site lineups for your side.",
  anubis: "Practise the mid and B-connector smokes; Anubis rounds are decided by water control.",
  dust2: "Learn the Xbox smoke and long-doors flashes before you queue.",
  inferno: "Banana control: rehearse the CT and coffins smokes and a molotov for the car spot.",
  mirage: "Window and connector smokes from T spawn are the first thing to get right.",
  nuke: "Outside smokes and the lobby flashes; know the vertical callouts.",
  overpass: "Monster and short-A utility; practise the B-site smokes from fountain.",
  train: "Ivy and T-connector smokes for A, and the B-halls flash.",
};

type Routine = { map: string; warmup: string[]; dpi: number | ""; sens: number | ""; crosshair: string; configId: string; goals: string[] };
type Saved = { id: string; name: string; tool: string; data: unknown };
type NetResult = { median: number; jitter: number; lost: number; n: number };

const LS = "cs2p:match-prep";
const TOOL = "match-prep";
const EMPTY: Routine = { map: "mirage", warmup: ["reaction", "aim", "recoil", "callouts"], dpi: 800, sens: 1.2, crosshair: "", configId: "", goals: ["", "", ""] };

function clean(v: unknown): Routine {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Routine>;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 && x < 100000 ? x : "");
  return {
    map: MAPS.some(([m]) => m === o.map) ? (o.map as string) : EMPTY.map,
    warmup: Array.isArray(o.warmup) ? o.warmup.filter((w): w is string => WARMUP.some((x) => x.id === w)) : EMPTY.warmup,
    dpi: num(o.dpi), sens: num(o.sens),
    crosshair: typeof o.crosshair === "string" ? o.crosshair.slice(0, 80) : "",
    configId: typeof o.configId === "string" ? o.configId.slice(0, 40) : "",
    goals: Array.isArray(o.goals) ? [0, 1, 2].map((i) => (typeof o.goals![i] === "string" ? o.goals![i].slice(0, 120) : "")) : ["", "", ""],
  };
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((j as { error?: string }).error ?? `Request failed (${res.status})`), { status: res.status });
  return j as T;
}

function Box({ k, done, tick, children }: { k: string; done: Record<string, boolean>; tick: (k: string) => void; children: React.ReactNode }) {
  return <label className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!done[k]} onChange={() => tick(k)} /><span>{children}</span></label>;
}

export function MatchPrep() {
  const [r, setR] = useState<Routine>(EMPTY);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [configs, setConfigs] = useState<Saved[]>([]);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [net, setNet] = useState<NetResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    try { const v = localStorage.getItem(LS); if (v) setR(clean(JSON.parse(v))); } catch {}
    api<{ configs: Saved[] }>("/api/saved-configs").then((j) => {
      setSignedIn(true);
      setConfigs(j.configs.filter((c) => c.tool !== TOOL));
      const mine = j.configs.find((c) => c.tool === TOOL);
      if (mine) { setSavedId(mine.id); setR(clean(mine.data)); }
    }).catch(() => setSignedIn(false));
  }, []);

  const set = <K extends keyof Routine>(k: K, v: Routine[K]) => setR((x) => ({ ...x, [k]: v }));
  const edpi = typeof r.dpi === "number" && typeof r.sens === "number" ? Math.round(r.dpi * r.sens) : null;
  const cm360 = edpi ? (2.54 * 360) / (edpi * 0.022) : null;
  const steps = useMemo(() => ["map", ...r.warmup.map((w) => `w:${w}`), "sens", "crosshair", ...CHECKS.map(([k]) => `c:${k}`), "net", "goals"], [r.warmup]);
  const progress = steps.filter((s) => done[s]).length;
  const tick = (k: string) => setDone((d) => ({ ...d, [k]: !d[k] }));

  const save = useCallback(async () => {
    setMsg(null);
    try { localStorage.setItem(LS, JSON.stringify(r)); } catch {}
    if (!signedIn) { setMsg("Saved in this browser. Sign in to keep it in your account."); return; }
    try {
      if (savedId) await api(`/api/saved-configs/${savedId}`, { method: "PATCH", body: JSON.stringify({ data: r }) });
      else { const j = await api<{ config: { id: string } }>("/api/saved-configs", { method: "POST", body: JSON.stringify({ tool: TOOL, name: "Match prep routine", data: r }) }); setSavedId(j.config.id); }
      setMsg("Saved to your account (Config Vault keeps earlier versions).");
    } catch (e) { setMsg((e as Error).message); }
  }, [r, savedId, signedIn]);

  async function testNetwork() {
    setTesting(true); setNet(null);
    const times: number[] = []; let lost = 0; const n = 12;
    for (let i = 0; i < n; i++) {
      const t = performance.now();
      try {
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 3000);
        const res = await fetch(`/api/health?ping=${Date.now()}`, { cache: "no-store", signal: ctl.signal });
        clearTimeout(to);
        if (res.ok) times.push(performance.now() - t); else lost++;
      } catch { lost++; }
      await new Promise((ok) => setTimeout(ok, 150));
    }
    const s = [...times].sort((a, b) => a - b);
    const median = s.length ? s[Math.floor(s.length / 2)] : 0;
    const jitter = times.length > 1 ? times.slice(1).reduce((a, v, i) => a + Math.abs(v - times[i]), 0) / (times.length - 1) : 0;
    setNet({ median: Math.round(median), jitter: Math.round(jitter), lost, n });
    setTesting(false);
  }

  const cfg = configs.find((c) => c.id === r.configId);

  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_280px]">
      <div className="grid content-start gap-4">
        <section className="card p-4" aria-labelledby="mp-map">
          <h2 id="mp-map" className="font-semibold text-silver">1. Map</h2>
          <div className="mt-2 flex flex-wrap gap-2">{MAPS.map(([m, l]) => <button key={m} type="button" aria-pressed={r.map === m} className={`btn btn-sm ${r.map === m ? "btn-primary" : "btn-ghost"}`} onClick={() => { set("map", m); setDone((d) => ({ ...d, map: true })); }}>{l}</button>)}</div>
          <p className="mt-2 text-sm text-mute">Utility to review: {PRACTICE[r.map]} <Link className="text-blue-2 underline" href={`/cs2-grenade-lineup-finder?map=${r.map}`}>Open lineups</Link> · <Link className="text-blue-2 underline" href={`/maps/${r.map}`}>Map guide</Link></p>
        </section>

        <section className="card p-4" aria-labelledby="mp-warm">
          <h2 id="mp-warm" className="font-semibold text-silver">2. Warm-up</h2>
          <p className="text-sm text-mute">Choose the drills for your routine, then tick them off as you go.</p>
          <ul className="mt-2 grid gap-2">{WARMUP.map((w) => {
            const on = r.warmup.includes(w.id);
            return (
              <li key={w.id} className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2 text-mute"><input type="checkbox" checked={on} onChange={() => set("warmup", on ? r.warmup.filter((x) => x !== w.id) : [...r.warmup, w.id])} /> in routine</label>
                {on && <Box done={done} tick={tick} k={`w:${w.id}`}>{w.href ? <Link className="text-blue-2 underline" href={w.id === "callouts" ? `${w.href}?map=${r.map}` : w.href} target="_blank">{w.label}</Link> : w.label}</Box>}
                {!on && <span className="text-mute line-through">{w.label}</span>}
              </li>
            );
          })}</ul>
        </section>

        <section className="card p-4" aria-labelledby="mp-sens">
          <h2 id="mp-sens" className="font-semibold text-silver">3. Sensitivity and crosshair</h2>
          <div className="mt-2 flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm text-mute">Mouse DPI<input className="input w-28" type="number" min={50} max={32000} value={r.dpi} onChange={(e) => set("dpi", e.target.value === "" ? "" : Number(e.target.value))} /></label>
            <label className="grid gap-1 text-sm text-mute">In-game sensitivity<input className="input w-28" type="number" step="0.01" min={0.01} max={20} value={r.sens} onChange={(e) => set("sens", e.target.value === "" ? "" : Number(e.target.value))} /></label>
          </div>
          {edpi && cm360 && <p className="mt-2 text-sm text-silver">eDPI <strong>{edpi}</strong> · {cm360.toFixed(1)} cm per 360° turn. <span className="text-mute">Check that the value in CS2 matches before you queue.</span></p>}
          <Box done={done} tick={tick} k="sens">Sensitivity in CS2 matches these numbers</Box>
          <label className="mt-3 grid gap-1 text-sm text-mute">Crosshair share code (from CS2 settings)<input className="input mono" value={r.crosshair} maxLength={80} placeholder="CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx" onChange={(e) => set("crosshair", e.target.value.trim())} /></label>
          <p className="mt-1 text-sm">{r.crosshair ? <Link className="text-blue-2 underline" href={`/cs2-crosshair-code-decoder?code=${encodeURIComponent(r.crosshair)}`} target="_blank">Preview this crosshair</Link> : <Link className="text-blue-2 underline" href="/cs2-crosshair-generator">Make a crosshair</Link>}</p>
          <Box done={done} tick={tick} k="crosshair">Crosshair is the one I want</Box>
          {signedIn && (
            <label className="mt-3 grid gap-1 text-sm text-mute">Config for this match (from your vault)
              <select className="input" value={r.configId} onChange={(e) => set("configId", e.target.value)}>
                <option value="">None</option>
                {configs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          {cfg && <p className="mt-1 text-sm text-mute">Open <Link className="text-blue-2 underline" href="/vault">your vault</Link> to copy “{cfg.name}”, then run <span className="mono">exec</span> with its file name in the console.</p>}
        </section>

        <section className="card p-4" aria-labelledby="mp-hw">
          <h2 id="mp-hw" className="font-semibold text-silver">4. Audio and hardware</h2>
          <div className="mt-2 grid gap-2">{CHECKS.map(([k, l]) => <Box key={k} done={done} tick={tick} k={`c:${k}`}>{l}</Box>)}</div>
        </section>

        <section className="card p-4" aria-labelledby="mp-net">
          <h2 id="mp-net" className="font-semibold text-silver">5. Connection check</h2>
          <p className="text-sm text-mute">Twelve small requests from your browser to CS2Police. This tests your own connection, not Valve&apos;s servers.</p>
          <button type="button" className="btn btn-ghost btn-sm mt-2" disabled={testing} onClick={testNetwork}>{testing ? "Testing…" : net ? "Test again" : "Run the check"}</button>
          {net && (
            <p className="mt-2 text-sm text-silver" role="status">
              Median {net.median} ms · jitter {net.jitter} ms · {net.lost} of {net.n} failed.{" "}
              <span className={net.lost > 0 || net.jitter > 30 ? "text-amber-200" : "text-emerald-200"}>{net.lost > 0 ? "Some requests failed: check Wi-Fi, cables or VPN before queueing." : net.jitter > 30 ? "Unstable: close downloads or move to a wired connection if you can." : "Looks stable."}</span>
            </p>
          )}
          <Box done={done} tick={tick} k="net">Connection checked</Box>
        </section>

        <section className="card p-4" aria-labelledby="mp-goals">
          <h2 id="mp-goals" className="font-semibold text-silver">6. Goals for this match</h2>
          <p className="text-sm text-mute">Up to three specific things, for example “trade my entry fragger” or “no dry peeks on CT”.</p>
          <div className="mt-2 grid gap-2">{r.goals.map((g, i) => <input key={i} className="input" maxLength={120} value={g} placeholder={`Goal ${i + 1}`} onChange={(e) => set("goals", r.goals.map((x, j) => (j === i ? e.target.value : x)))} />)}</div>
          <Box done={done} tick={tick} k="goals">Goals set</Box>
          <p className="mt-2 text-sm text-mute">After the match, log it in <Link className="text-blue-2 underline" href="/match-review">Match Review</Link> and check whether you met them.</p>
        </section>
      </div>

      <aside className="card sticky top-20 h-fit p-4">
        <p className="text-sm text-mute">Ready check</p>
        <p className="display text-3xl font-bold text-silver">{progress}/{steps.length}</p>
        <div className="mt-2 h-2 rounded bg-white/10"><div className="h-2 rounded bg-blue" style={{ width: `${(progress / steps.length) * 100}%` }} /></div>
        <button type="button" className="btn btn-primary mt-4 w-full" onClick={save}>Save routine</button>
        <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => setDone({})}>Reset checklist</button>
        {msg && <p className="mt-2 text-sm text-mute" role="status">{msg}</p>}
        {signedIn === false && <p className="mt-3 text-xs text-mute"><Link className="underline" href="/signin?next=/match-prep">Sign in with Steam</Link> to save the routine to your account and pick a config from your vault.</p>}
        <a className="btn btn-ghost mt-3 w-full" href="steam://rungameid/730">Launch CS2</a>
        <p className="mt-1 text-xs text-dim">Opens Steam&apos;s own launch link.</p>
      </aside>
    </div>
  );
}
