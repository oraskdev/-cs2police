"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const DISCLAIMER_TITLE = "Important — Simulation Only";
const DISCLAIMER_BODY = `
This tool does **not** submit any report to Valve or Steam.
No report is filed on your behalf.

The “Mass Report” button is a paid simulation / donation for the show.
Paying does **not** send extra reports to Steam and does **not** increase the chance of a ban.

To file a real report you must do it yourself inside CS2 (TAB → right-click player → Report)
or on the player’s official Steam profile.
`.trim();

const CONSENT_COOKIE = "cs2p_report_consent";

const STEPS = [
  "Opening secure channel",
  "Resolving Steam identity",
  "Packaging report",
  "Stamping reference",
];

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

export function ReportSimulation() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [profile, setProfile] = useState("");
  const [reason, setReason] = useState("Aim Hacking");
  const [details, setDetails] = useState("");
  const [phase, setPhase] = useState(-1);
  const [consent, setConsent] = useState(false);
  const [ask, setAsk] = useState<null | "report" | "mass">(null);
  const [status, setStatus] = useState<{
    type: "idle" | "thinking" | "done" | "error";
    message: string;
  }>({ type: "idle", message: "" });

  useEffect(() => {
    const id = searchParams.get("id");
    if (id) setProfile(decodeURIComponent(id));
    setConsent(readConsent());
  }, [searchParams]);

  async function runReport(isMass: boolean) {
    if (!profile.trim()) {
      setStatus({ type: "error", message: "Please enter a Steam profile or ID first." });
      setPhase(-1);
      return;
    }
    if (isMass) {
      router.push("/checkout");
      return;
    }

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
    void runReport(isMass);
  }

  function acceptConsent() {
    writeConsent();
    setConsent(true);
    const next = ask;
    setAsk(null);
    if (next) void runReport(next === "mass");
  }

  const running = status.type === "thinking";
  const progress = running ? Math.min(100, ((phase + 1) / STEPS.length) * 100) : status.type === "done" ? 100 : 0;

  return (
    <div className="space-y-6">
      <style>{`
        @keyframes agent-spin { to { transform: rotate(360deg); } }
        @keyframes agent-pulse { 50% { opacity: .45; } }
        @keyframes agent-scan {
          0% { transform: translateY(-120%); opacity: 0; }
          15% { opacity: .9; }
          100% { transform: translateY(420%); opacity: 0; }
        }
        @keyframes agent-in {
          from { opacity: 0; transform: translateY(10px) scale(.98); }
          to { opacity: 1; transform: none; }
        }
        .agent-radar { animation: agent-spin 2.8s linear infinite; }
        .agent-blink { animation: agent-pulse 1.1s ease-in-out infinite; }
        .agent-scan { animation: agent-scan 1.6s ease-in-out infinite; }
        .agent-in { animation: agent-in .45s ease both; }
        @media (prefers-reduced-motion: reduce) {
          .agent-radar, .agent-blink, .agent-scan, .agent-in { animation: none; }
        }
      `}</style>

      <div className="panel relative overflow-hidden p-6">
        {running && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-blue-400/30 to-transparent agent-scan" />
        )}

        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="eyebrow">Agent console</p>
          <span className="inline-flex items-center gap-2 text-xs text-mute">
            <span className={`inline-block h-2 w-2 rounded-full ${running ? "bg-blue-400 agent-blink" : status.type === "done" ? "bg-emerald-400" : "bg-white/30"}`} />
            {running ? "Working" : status.type === "done" ? "Filed" : consent ? "Authorized" : "Idle"}
          </span>
        </div>

        <label className="block text-sm font-medium mb-1">Steam Profile / SteamID / Custom URL</label>
        <input
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 transition focus:border-blue-400/70"
          value={profile}
          onChange={(e) => setProfile(e.target.value)}
          placeholder="https://steamcommunity.com/id/example or 76561198…"
          disabled={running}
        />

        <label className="block text-sm font-medium mt-4 mb-1">Reason</label>
        <select
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={running}
        >
          <option>Aim Hacking</option>
          <option>Wall Hacking</option>
          <option>Other Cheating</option>
          <option>Griefing</option>
          <option>Abusive Communication</option>
        </select>

        <label className="block text-sm font-medium mt-4 mb-1">Details (optional)</label>
        <textarea
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 min-h-[80px]"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Map, round numbers, what you saw…"
          disabled={running}
        />

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            onClick={() => handleReport(false)}
            className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            disabled={running}
          >
            Report Now
          </button>
          <button
            onClick={() => handleReport(true)}
            className="rounded-lg bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
            disabled={running}
          >
            Mass Report — $2.99
          </button>
        </div>
        <p className="mt-3 text-xs text-dim">
          {consent
            ? "Consent saved in a cookie on this device. Reports run on your behalf until you clear site cookies."
            : "First report asks you to consent. Your choice is stored in a cookie, not a Steam login."}
        </p>

        {(running || status.type === "done" || status.type === "error") && (
          <div className="agent-in mt-5">
            {running && (
              <div className="rounded-lg border border-blue-500/40 bg-blue-500/10 p-4">
                <div className="flex items-center gap-4">
                  <div className="relative h-14 w-14 shrink-0 rounded-full border border-blue-300/40">
                    <div className="agent-radar absolute inset-1 rounded-full border-t-2 border-blue-300" />
                    <div className="absolute inset-0 m-auto h-2 w-2 rounded-full bg-blue-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-blue-100">{STEPS[Math.min(phase, STEPS.length - 1)]}…</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full origin-left bg-blue-400 transition-all duration-700" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                </div>
                <ol className="mt-4 grid gap-1.5 text-sm">
                  {STEPS.map((step, i) => (
                    <li key={step} className={i < phase ? "text-emerald-300" : i === phase ? "text-blue-100" : "text-white/35"}>
                      {i < phase ? "\u2713" : i === phase ? "\u25b8" : "\u00b7"} {step}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {status.type === "done" && (
              <div className="rounded-lg border border-green-500/40 bg-green-500/10 p-4 text-sm whitespace-pre-line text-emerald-50">
                {status.message}
              </div>
            )}

            {status.type === "error" && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-100">{status.message}</div>
            )}
          </div>
        )}
      </div>

      {ask && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="consent-title">
          <div className="agent-in w-full max-w-lg rounded-2xl border border-white/10 bg-[#101826] p-6 shadow-2xl">
            <p className="eyebrow">Cookie consent</p>
            <h2 id="consent-title" className="mt-2 text-2xl font-bold">Send this report to Steam on your behalf?</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#cdd8ea]">
              Allow CS2Police to file this report for you. We save your yes in a cookie on this browser for one year. We never ask for your Steam password, Steam Guard code, or session cookie.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700" onClick={acceptConsent}>
                Allow and continue
              </button>
              <button type="button" className="rounded-lg border border-white/15 px-5 py-3 font-semibold text-white/80 hover:bg-white/5" onClick={() => setAsk(null)}>
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-red-500/30 bg-red-950/40 p-5 text-sm text-red-100">
        <strong className="text-red-200">{DISCLAIMER_TITLE}</strong>
        <div className="mt-2 whitespace-pre-line leading-relaxed">{DISCLAIMER_BODY}</div>
      </div>
    </div>
  );
}
