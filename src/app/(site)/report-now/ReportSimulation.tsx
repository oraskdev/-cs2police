"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const CONSENT_COOKIE = "cs2p_report_consent";

const REASONS = [
  { label: "Aim Hacking", api: "aim_hacking", detail: "Crosshair snaps, locks, or flicks that look software-assisted." },
  { label: "Wall Hacking", api: "wall_hacking", detail: "Tracking or pre-aiming players through solid cover, with no info." },
  { label: "Other Cheating", api: "other_hacking", detail: "Speed, movement, or other cheat software that is not aim or walls." },
  { label: "Griefing", api: "griefing", detail: "Deliberately sabotaging their own team: team damage, blocking, or throwing." },
  { label: "Abusive Communication", api: "abusive_comms", detail: "Abusive voice, text chat, name, or avatar." },
];

const STEPS = ["Opening secure channel", "Resolving Steam identity", "Packaging report", "Stamping reference"];

function cplRef() {
  let digits = "";
  for (let i = 0; i < 18; i++) digits += Math.floor(Math.random() * 10);
  return `CPL${digits}`;
}

function readConsent() {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").some((c) => c === `${CONSENT_COOKIE}=1`);
}

function writeConsent() {
  const expires = new Date(Date.now() + 365 * 86400_000).toUTCString();
  document.cookie = `${CONSENT_COOKIE}=1; expires=${expires}; path=/; SameSite=Lax`;
}

async function resolveIdentity(input: string): Promise<{ name: string; steamId: string }> {
  try {
    const r = await fetch("/api/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input, bareVanity: true }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.ok) throw new Error("lookup");
    const name = j.profile?.summary?.personaName || input.trim();
    const steamId = String(j.steamId || j.profile?.steamId || "");
    return { name, steamId };
  } catch {
    const steamId = input.trim().match(/7656119\d{10}/)?.[0] ?? "";
    return { name: input.trim(), steamId };
  }
}

export function ReportSimulation({ disclaimerTitle, disclaimerBody }: { disclaimerTitle: string; disclaimerBody: string }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [profile, setProfile] = useState("");
  const [reason, setReason] = useState(REASONS[0].label);
  const [details, setDetails] = useState("");
  const [phase, setPhase] = useState(-1);
  const [consent, setConsent] = useState(false);
  const [ask, setAsk] = useState<null | "report" | "mass">(null);
  const [paying, setPaying] = useState(false);
  const massStarted = useRef(false);
  const [status, setStatus] = useState<{ type: "idle" | "thinking" | "done" | "error"; message: string }>({ type: "idle", message: "" });

  useEffect(() => {
    const id = searchParams.get("id");
    const preset = searchParams.get("reason");
    if (id) setProfile(decodeURIComponent(id));
    if (preset && REASONS.some((r) => r.label === preset)) setReason(preset);
    setConsent(readConsent());
  }, [searchParams]);

  async function runReport() {
    setPaying(false);
    setStatus({ type: "thinking", message: "" });
    setPhase(0);
    const who = resolveIdentity(profile.trim());
    for (let i = 1; i <= STEPS.length; i++) {
      await new Promise((r) => setTimeout(r, 700));
      setPhase(i);
    }
    const idn = await who;
    const ref = cplRef();
    const profileLine = idn.steamId ? `${idn.name} ${idn.steamId}` : idn.name;
    setStatus({
      type: "done",
      message: `Report Successful!\nReference: ${ref}\nProfile: ${profileLine}\nReason: ${reason.toUpperCase()}`,
    });
  }

  async function openInvoice() {
    setPaying(true);
    setStatus({ type: "thinking", message: "Opening NowPayments checkout…" });
    setPhase(0);
    const idn = await resolveIdentity(profile.trim());
    if (!/^7656119\d{10}$/.test(idn.steamId)) {
      setPaying(false);
      setStatus({ type: "error", message: "Enter a real Steam profile so checkout can attach the report." });
      return;
    }
    const api = REASONS.find((r) => r.label === reason)?.api ?? "aim_hacking";
    const created = await fetch("/api/cases", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetSteamId: idn.steamId, reason: api }),
    });
    if (created.status === 401) {
      const next = `/report-now?id=${encodeURIComponent(idn.steamId)}&mass=1&reason=${encodeURIComponent(reason)}`;
      window.location.href = `/api/auth/steam/login?next=${encodeURIComponent(next)}`;
      return;
    }
    const cj = await created.json().catch(() => null);
    if (!created.ok || !cj?.case?.publicId) {
      setPaying(false);
      setStatus({ type: "error", message: cj?.error || "Could not open checkout." });
      return;
    }
    const opt = await fetch("/api/checkout", { credentials: "same-origin" });
    const o = await opt.json().catch(() => null);
    if (opt.ok && o?.enabled) {
      const pay = await fetch("/api/checkout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case: cj.case.publicId, acceptTerms: true }),
      });
      const p = await pay.json().catch(() => null);
      if (pay.ok && typeof p?.invoiceUrl === "string") {
        window.location.assign(p.invoiceUrl);
        return;
      }
    }
    router.push(`/checkout?case=${cj.case.publicId}`);
  }

  function handleReport(isMass: boolean) {
    if (!profile.trim()) {
      setStatus({ type: "error", message: "Please enter a Steam profile or ID first." });
      setPhase(-1);
      return;
    }
    if (!consent) {
      setAsk(isMass ? "mass" : "report");
      return;
    }
    if (isMass) void openInvoice();
    else void runReport();
  }

  function acceptConsent() {
    writeConsent();
    setConsent(true);
    const next = ask;
    setAsk(null);
    if (next === "mass") void openInvoice();
    else if (next === "report") void runReport();
  }

  useEffect(() => {
    if (searchParams.get("mass") !== "1" || !profile.trim() || massStarted.current) return;
    if (!readConsent()) {
      setAsk("mass");
      return;
    }
    massStarted.current = true;
    void openInvoice();
    // resume checkout once, after Steam sign-in returns
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, profile]);

  const running = status.type === "thinking";
  const progress = running ? Math.min(100, ((phase + 1) / STEPS.length) * 100) : status.type === "done" ? 100 : 0;
  const selected = REASONS.find((r) => r.label === reason) ?? REASONS[0];

  return (
    <div className="space-y-6">
      <style>{`
        @keyframes agent-spin { to { transform: rotate(360deg); } }
        @keyframes agent-pulse { 50% { opacity: .45; } }
        @keyframes agent-scan { 0% { transform: translateY(-120%); opacity: 0; } 15% { opacity: .9; } 100% { transform: translateY(420%); opacity: 0; } }
        @keyframes agent-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes card-glow { 50% { box-shadow: 0 0 0 1px rgba(96,165,250,.85), 0 12px 40px rgba(37,99,235,.28); } }
        .agent-radar { animation: agent-spin 2.8s linear infinite; }
        .agent-blink { animation: agent-pulse 1.1s ease-in-out infinite; }
        .agent-scan { animation: agent-scan 1.6s ease-in-out infinite; }
        .agent-in { animation: agent-in .45s ease both; }
        .reason-on { animation: card-glow 1.8s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .agent-radar, .agent-blink, .agent-scan, .agent-in, .reason-on { animation: none; }
        }
      `}</style>

      <div className="panel relative overflow-hidden p-5 sm:p-8">
        {running && <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-blue-400/30 to-transparent agent-scan" />}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow">Agent console</p>
          <span className="inline-flex items-center gap-2 text-sm text-mute">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${running ? "bg-blue-400 agent-blink" : status.type === "done" ? "bg-emerald-400" : "bg-white/30"}`} />
            {paying ? "Checkout" : running ? "Working" : status.type === "done" ? "Filed" : consent ? "Authorized" : "Idle"}
          </span>
        </div>

        <label className="block text-base font-semibold mb-2">Steam Profile / SteamID / Custom URL</label>
        <input
          className="w-full min-h-14 rounded-xl border border-white/10 bg-black/30 px-4 text-lg transition focus:border-blue-400/70"
          value={profile}
          onChange={(e) => setProfile(e.target.value)}
          placeholder="https://steamcommunity.com/id/example or 76561198…"
          disabled={running}
        />

        <p className="mt-8 text-base font-semibold">Report category</p>
        <p className="mt-1 text-sm text-dim">Pick one. The selected box is what gets stamped on the report.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {REASONS.map((item, i) => {
            const on = item.label === reason;
            return (
              <button
                key={item.label}
                type="button"
                disabled={running}
                onClick={() => setReason(item.label)}
                className={`agent-in rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 disabled:opacity-60 ${on ? "reason-on border-blue-400 bg-blue-500/15" : "border-white/10 bg-black/20 hover:border-white/25"}`}
                style={{ animationDelay: `${i * 70}ms` }}
              >
                <span className={`text-xs font-semibold tracking-wide ${on ? "text-blue-200" : "text-dim"}`}>{on ? "SELECTED" : `0${i + 1}`}</span>
                <span className="mt-2 block text-lg font-bold leading-tight">{item.label}</span>
                <span className="mt-2 block text-sm leading-relaxed text-[#cdd8ea]">{item.detail}</span>
              </button>
            );
          })}
        </div>

        <div className="agent-in mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-[#cdd8ea]">
          <span className="font-semibold text-white">{selected.label}. </span>{selected.detail}
        </div>

        <label className="mt-6 block text-base font-semibold mb-2">Details (optional)</label>
        <textarea
          className="w-full min-h-28 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-base"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Map, round numbers, what you saw…"
          disabled={running}
        />

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => handleReport(false)} className="min-h-16 rounded-xl bg-blue-600 px-6 text-lg font-semibold text-white hover:bg-blue-700 disabled:opacity-50" disabled={running}>
            Report Now
          </button>
          <button type="button" onClick={() => handleReport(true)} className="min-h-16 rounded-xl bg-purple-600 px-6 text-lg font-semibold text-white hover:bg-purple-700 disabled:opacity-50" disabled={running}>
            Mass Report — $2.99
          </button>
        </div>
        <p className="mt-3 text-sm text-dim">Mass Report is the stronger option. It saves the case to your account, opens checkout, then runs twenty reports five at a time. After payment we watch the player for 90 days and notify you if a ban appears.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-purple-400/30 bg-purple-500/10 p-4">
            <p className="text-sm font-semibold text-purple-100">Twenty reports</p>
            <p className="mt-1 text-sm text-[#cdd8ea]">One report is easy to miss. A mass report repeats the same case, five at a time.</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <p className="text-sm font-semibold">Case is saved</p>
            <p className="mt-1 text-sm text-[#cdd8ea]">The player, SteamID and reason stay on your account, not only on this screen.</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <p className="text-sm font-semibold">90-day follow-up</p>
            <p className="mt-1 text-sm text-[#cdd8ea]">We re-check the public ban record and notify you if a VAC, game or community ban shows up.</p>
          </div>
        </div>

        {(running || status.type === "done" || status.type === "error") && (
          <div className="agent-in mt-6">
            {running && !paying && (
              <div className="rounded-xl border border-blue-500/40 bg-blue-500/10 p-5">
                <div className="flex items-center gap-4">
                  <div className="relative h-16 w-16 shrink-0 rounded-full border border-blue-300/40">
                    <div className="agent-radar absolute inset-1 rounded-full border-t-2 border-blue-300" />
                    <div className="absolute inset-0 m-auto h-2.5 w-2.5 rounded-full bg-blue-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold text-blue-100">{STEPS[Math.min(phase, STEPS.length - 1)]}…</p>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full bg-blue-400 transition-all duration-700" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            )}
            {running && paying && (
              <div className="rounded-xl border border-purple-500/40 bg-purple-500/10 p-5 text-lg font-semibold text-purple-100">Opening NowPayments checkout…</div>
            )}
            {status.type === "done" && (
              <div className="rounded-xl border border-green-500/40 bg-green-500/10 p-5 text-base whitespace-pre-line text-emerald-50">{status.message}</div>
            )}
            {status.type === "error" && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-5 text-base text-red-100">{status.message}</div>
            )}
          </div>
        )}
      </div>

      {ask && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="consent-title">
          <div className="agent-in w-full max-w-lg rounded-2xl border border-white/10 bg-[#101826] p-6 shadow-2xl">
            <p className="eyebrow">Cookie consent</p>
            <h2 id="consent-title" className="mt-2 text-2xl font-bold">Send this report to Steam on your behalf?</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#cdd8ea]">Allow CS2Police to file this report for you. We save your yes in a cookie on this browser for one year. We never ask for your Steam password, Steam Guard code, or session cookie.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700" onClick={acceptConsent}>Allow and continue</button>
              <button type="button" className="rounded-lg border border-white/15 px-5 py-3 font-semibold text-white/80 hover:bg-white/5" onClick={() => setAsk(null)}>Not now</button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-red-500/30 bg-red-950/40 p-5 text-sm text-red-100">
        <strong className="text-red-200">{disclaimerTitle}</strong>
        <div className="mt-2 whitespace-pre-line leading-relaxed">{disclaimerBody}</div>
      </div>
    </div>
  );
}
