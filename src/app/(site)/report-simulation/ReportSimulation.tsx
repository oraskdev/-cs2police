"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";

// ============================================================
// EDIT THE DISCLAIMER TEXT BELOW — this is the only place
// you need to change the wording.
// ============================================================
const DISCLAIMER_TITLE = "Important — Simulation Only";
const DISCLAIMER_BODY = `
This tool does **not** submit any report to Valve or Steam.
No report is filed on your behalf.

The “Mass Report” button is a paid simulation / donation for the show.
Paying does **not** send extra reports to Steam and does **not** increase the chance of a ban.

To file a real report you must do it yourself inside CS2 (TAB → right-click player → Report)
or on the player’s official Steam profile.
`.trim();
// ============================================================

export function ReportSimulation() {
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState("");
  const [reason, setReason] = useState("Aim Hacking");
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState<{
    type: "idle" | "thinking" | "done" | "error";
    message: string;
  }>({ type: "idle", message: "" });

  useEffect(() => {
    const id = searchParams.get("id");
    if (id) setProfile(decodeURIComponent(id));
  }, [searchParams]);

  async function handleReport(isMass: boolean) {
    if (!profile.trim()) {
      setStatus({ type: "error", message: "Please enter a Steam profile or ID first." });
      return;
    }

    if (isMass) {
      const accepted = window.confirm(
        "Mass Report Simulation — $2.99\n\n" +
          "This is a donation for the simulation experience only.\n" +
          "No real reports will be sent to Valve.\n\n" +
          "Do you accept and want to continue?"
      );
      if (!accepted) return;

      setStatus({ type: "thinking", message: "Creating payment invoice…" });
      try {
        const r = await fetch("/api/payments/simulation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile, reason }),
        });
        const j = await r.json();
        if (!r.ok || !j.invoiceUrl) {
          setStatus({ type: "error", message: j.error || "Could not create invoice. Try again later." });
          return;
        }
        window.location.href = j.invoiceUrl;
        return;
      } catch {
        setStatus({ type: "error", message: "Network error while creating the invoice." });
        return;
      }
    }

    setStatus({ type: "thinking", message: "Processing simulation…" });
    await new Promise((r) => setTimeout(r, 2000));

    const ref = "SIM-" + Math.random().toString(36).slice(2, 10).toUpperCase();
    setStatus({
      type: "done",
      message: `${isMass ? "Mass Report Simulation" : "Report Simulation"} complete.\nReference: ${ref}\n\nProfile: ${profile}\nReason: ${reason}\n\nThis was a simulation. Nothing was sent to Valve.`,
    });
  }

  return (
    <div className="space-y-6">
      <div className="panel p-6">
        <label className="block text-sm font-medium mb-1">Steam Profile / SteamID / Custom URL</label>
        <input
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2"
          value={profile}
          onChange={(e) => setProfile(e.target.value)}
          placeholder="https://steamcommunity.com/id/example or 76561198…"
        />

        <label className="block text-sm font-medium mt-4 mb-1">Reason</label>
        <select
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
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
        />

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            onClick={() => handleReport(false)}
            className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            disabled={status.type === "thinking"}
          >
            Report Now
          </button>
          <button
            onClick={() => handleReport(true)}
            className="rounded-lg bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
            disabled={status.type === "thinking"}
          >
            Mass Report — $2.99
          </button>
        </div>

        {status.type !== "idle" && (
          <div
            className={`mt-5 rounded-lg border p-4 text-sm whitespace-pre-line ${
              status.type === "thinking"
                ? "border-blue-500/40 bg-blue-500/10"
                : status.type === "done"
                ? "border-green-500/40 bg-green-500/10"
                : "border-red-500/40 bg-red-500/10"
            }`}
          >
            {status.type === "thinking" && (
              <span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
            )}
            {status.message}
          </div>
        )}
      </div>

      {/* Editable disclaimer */}
      <div className="rounded-lg border border-red-500/30 bg-red-950/40 p-5 text-sm text-red-100">
        <strong className="text-red-200">{DISCLAIMER_TITLE}</strong>
        <div className="mt-2 whitespace-pre-line leading-relaxed">{DISCLAIMER_BODY}</div>
      </div>
    </div>
  );
}
