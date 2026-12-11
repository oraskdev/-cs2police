"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function RewardAction({ action, open, number, cycle }: {
  action: "enroll" | "redeem" | "enrollment" | "trade" | "deliver";
  open?: boolean; number?: number; cycle?: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [link, setLink] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(""); setLink("");
    const f = new FormData(e.currentTarget);
    const data: Record<string, unknown> = { action, number, open, cycle };
    for (const [key, value] of f.entries()) {
      if (key === "priceUsd") data.steamPriceCents = Math.round(Number(value) * 100);
      else if (key === "accept" || key === "confirm") data[key] = value === "on";
      else data[key] = value;
    }
    try {
      const admin = action === "enrollment" || action === "trade" || action === "deliver";
      const res = await fetch(admin ? "/api/admin/name-rewards" : "/api/name-rewards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Try again shortly.");
      if (result.url) setLink(result.url);
      else { setMsg("Saved."); router.refresh(); }
    } catch (err) { setMsg(err instanceof Error ? err.message : "Please try again."); }
    finally { setBusy(false); }
  }
  const labels = { enroll: "Verify my name and enroll", redeem: "Request my skin", enrollment: open ? "Reopen enrollment" : "Pause new enrollments", trade: "Reveal Steam trade link", deliver: "Confirm completed delivery" };
  return <form onSubmit={submit} className="space-y-3">
    {action === "enroll" && <>
      <label className="flex gap-2"><input type="checkbox" name="accept" required />I agree to the hourly public name checks and the seven-day reward rules shown here.</label>
    </>}
    {action === "redeem" && <label className="block">Your <a className="text-blue-2 underline" href="https://steamcommunity.com/my/tradeoffers/privacy" target="_blank" rel="noopener noreferrer">Steam trade URL</a><input className="input mt-1" name="tradeUrl" type="url" required maxLength={300} placeholder="https://steamcommunity.com/tradeoffer/new/?…" /></label>}
    {action === "deliver" && <>
      <label className="block">Skin sent, including wear<input required name="skin" className="input" maxLength={160} /></label>
      <label className="block">Steam Community Market value on the day sent (USD)<input required className="input" name="priceUsd" type="number" min="0.01" step="0.01" /></label>
      <label className="block">Date the offer was sent (UTC)<input required className="input" name="priceDate" type="date" max={new Date().toISOString().slice(0,10)} /></label>
      <label className="block">Accepted Steam trade offer ID<input className="input" name="offerId" required pattern="[1-9][0-9]{0,19}" /><span className="text-xs text-mute">Confirm after verifying acceptance in Steam.</span></label>
    </>}
    <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Working…" : labels[action]}</button>
    {msg && <p role="status" className="text-sm">{msg}</p>}
    {link && <a href={link} rel="noreferrer" target="_blank" className="block text-blue-2 underline">Open member’s Steam trade offer</a>}
  </form>;
}
