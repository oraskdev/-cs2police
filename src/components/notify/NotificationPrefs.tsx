"use client";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import {
  BRIEFING_SUBJECTS, BRIEFING_SUBJECT_LABEL, CHANNELS, CHANNEL_LABEL, TOPICS, TOPIC_INFO,
  type BriefingSubject, type Channel, type Topic, type TopicChannels,
} from "@/lib/notify/shared";
import type { NotificationPrefsView } from "@/lib/notify/prefs";

type Msg = { ok: boolean; text: string } | null;
const LEADS = [5, 10, 15, 30, 45, 60, 120, 180];
/** Topics that are live today. The others are stored so features can use them, and shown as "coming". */
const LIVE_TOPICS: Topic[] = ["daily_briefing", "training_reminder", "match_reminder", "price_alert"];

async function call(url: string, method: string, payload?: unknown) {
  try {
    const r = await fetch(url, { method, credentials: "same-origin", headers: payload === undefined ? undefined : { "Content-Type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: r.ok, data };
  } catch {
    return { ok: false, data: { error: "Network error. Check your connection and try again." } as Record<string, unknown> };
  }
}
const err = (d: Record<string, unknown>, f: string) => (typeof d.error === "string" ? d.error : f);

function b64ToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type PushState = "unsupported" | "ios-install" | "denied" | "off" | "on" | "unknown";

function detectPush(): Promise<{ state: PushState; endpoint: string | null }> {
  if (typeof window === "undefined") return Promise.resolve({ state: "unknown", endpoint: null });
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return Promise.resolve({ state: ios && !standalone ? "ios-install" : "unsupported", endpoint: null });
  }
  if (Notification.permission === "denied") return Promise.resolve({ state: "denied", endpoint: null });
  return navigator.serviceWorker.getRegistration().then(async (reg) => {
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return { state: sub ? "on" : "off", endpoint: sub?.endpoint ?? null } as const;
  }).catch(() => ({ state: "off" as const, endpoint: null }));
}

export function NotificationPrefs({ initial }: { initial: NotificationPrefsView }) {
  const id = useId();
  const [p, setP] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [push, setPush] = useState<{ state: PushState; endpoint: string | null }>({ state: "unknown", endpoint: null });
  const [pushMsg, setPushMsg] = useState<Msg>(null);
  const [zones, setZones] = useState<string[]>([initial.timezone]);
  const [deviceTz, setDeviceTz] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
    void detectPush().then((s) => { if (alive) setPush(s); });
    // Defer to keep the effect free of synchronous state updates.
    queueMicrotask(() => {
      if (!alive) return;
      setDeviceTz(tz || null);
      setZones([...new Set(["UTC", initial.timezone, ...(tz ? [tz] : []), ...all])]);
    });
    return () => { alive = false; };
  }, [initial.timezone]);

  const dirty = useMemo(() => JSON.stringify(p) !== saved, [p, saved]);
  const setTopic = (t: Topic, c: Channel, v: boolean) => { setP({ ...p, topics: { ...p.topics, [t]: { ...p.topics[t], [c]: v } } }); setMsg(null); };
  const usable = (c: Channel) => c === "inApp" || (c === "email" ? p.emailVerified : p.pushAvailable);
  const channels = CHANNELS.filter((c) => c !== "push" || p.pushAvailable);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await call("/api/notifications/prefs", "PUT", {
      timezone: p.timezone, channels: p.channels, topics: p.topics, briefingHour: p.briefingHour,
      briefingSubjects: p.briefingSubjects, trainingTime: p.trainingTime, matchLeadMinutes: p.matchLeadMinutes,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: err(r.data, "Could not save your notification settings.") });
    const next = r.data.prefs as NotificationPrefsView;
    setP(next); setSaved(JSON.stringify(next));
    setMsg({ ok: true, text: "Notification settings saved." });
  }

  async function enablePush() {
    setPushMsg(null);
    const k = await call("/api/notifications/push", "GET");
    const key = typeof k.data.publicKey === "string" ? k.data.publicKey : null;
    if (!key) return setPushMsg({ ok: false, text: "Browser push is not available on this server." });
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setPush({ state: perm === "denied" ? "denied" : "off", endpoint: null }); return setPushMsg({ ok: false, text: "Notifications were not allowed in this browser." }); }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
      const r = await call("/api/notifications/push", "POST", sub.toJSON());
      if (!r.ok) { await sub.unsubscribe().catch(() => {}); return setPushMsg({ ok: false, text: err(r.data, "Could not turn on notifications for this device.") }); }
      setPush({ state: "on", endpoint: sub.endpoint });
      setP((x) => ({ ...x, pushDevices: x.pushDevices + 1, channels: { ...x.channels, push: true } }));
      setPushMsg({ ok: true, text: "This device will receive the notifications you switch on for browser push. Save your settings below." });
    } catch {
      setPushMsg({ ok: false, text: "This browser refused the push subscription." });
    }
  }

  async function disablePush() {
    setPushMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = sub?.endpoint ?? push.endpoint;
      if (sub) await sub.unsubscribe().catch(() => {});
      if (endpoint) await call("/api/notifications/push", "DELETE", { endpoint });
      setPush({ state: "off", endpoint: null });
      setP((x) => ({ ...x, pushDevices: Math.max(0, x.pushDevices - 1) }));
      setPushMsg({ ok: true, text: "Notifications are off for this device." });
    } catch {
      setPushMsg({ ok: false, text: "Could not turn off notifications for this device." });
    }
  }

  async function testPush() {
    setPushMsg(null);
    const r = await call("/api/notifications/test", "POST");
    setPushMsg(r.ok ? { ok: true, text: Number(r.data.sent) > 0 ? "Test notification sent." : "No device accepted the test notification." } : { ok: false, text: err(r.data, "Could not send a test notification.") });
  }

  return (
    <form onSubmit={save} noValidate className="grid gap-6" data-testid="notification-prefs">
      <fieldset className="grid gap-3">
        <legend className="text-lg font-bold">Channels</legend>
        <p className="text-sm text-mute">A topic below is only delivered on a channel that is switched on here.</p>
        {channels.map((c) => (
          <label key={c} htmlFor={`${id}-ch-${c}`} className={`flex min-h-11 items-start gap-3 rounded-xl border border-line p-3 ${usable(c) ? "cursor-pointer hover:border-line-2" : "opacity-70"}`}>
            <input id={`${id}-ch-${c}`} type="checkbox" className="mt-0.5 shrink-0" disabled={!usable(c)} checked={p.channels[c] && usable(c)} onChange={(e) => { setP({ ...p, channels: { ...p.channels, [c]: e.target.checked } }); setMsg(null); }} />
            <span className="min-w-0">
              <span className="block font-semibold text-silver">{CHANNEL_LABEL[c]}</span>
              <span className="block text-sm text-mute">
                {c === "inApp" && "Shown in your dashboard under Notifications."}
                {c === "email" && (p.emailVerified ? <>Sent to {p.email}. Every email has a one-click unsubscribe link.</> : <>Needs a verified email address. <Link className="text-blue-2 underline" href="/dashboard?tab=settings">Add one in Email &amp; alerts</Link>.</>)}
                {c === "push" && <>Notifications from this site in your browser or installed app, on {p.pushDevices === 1 ? "1 device" : `${p.pushDevices} devices`}.</>}
              </span>
            </span>
          </label>
        ))}
        {p.pushAvailable && (
          <div className="rounded-xl border border-line p-3 text-sm" data-testid="push-device">
            <p className="font-semibold text-silver">Browser push on this device</p>
            {push.state === "ios-install" && <p className="mt-1 text-mute">On iPhone and iPad, web notifications only work in the installed app: tap Share, then <strong>Add to Home Screen</strong>, open CS2Police from your Home Screen and turn notifications on there (iOS 16.4 or later).</p>}
            {push.state === "unsupported" && <p className="mt-1 text-mute">This browser does not support web push notifications.</p>}
            {push.state === "denied" && <p className="mt-1 text-mute">Notifications are blocked for this site in your browser settings. Allow them there, then reload this page.</p>}
            {(push.state === "off" || push.state === "on") && (
              <div className="mt-2 flex flex-wrap gap-2">
                {push.state === "off" ? <button type="button" className="btn btn-ghost btn-sm" onClick={enablePush}>Turn on for this device</button>
                  : <><button type="button" className="btn btn-ghost btn-sm" onClick={disablePush}>Turn off for this device</button><button type="button" className="btn btn-ghost btn-sm" onClick={testPush}>Send a test</button></>}
              </div>
            )}
            <p className="mt-2 text-xs text-dim">On iPhone and iPad this only works after adding CS2Police to the Home Screen.</p>
            <p aria-live="polite" className="mt-1">{pushMsg && <span role={pushMsg.ok ? "status" : "alert"} className={pushMsg.ok ? "text-ok" : "text-danger"}>{pushMsg.text}</span>}</p>
          </div>
        )}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="text-lg font-bold">Topics</legend>
        <ul className="grid gap-3">
          {TOPICS.map((t) => {
            const live = LIVE_TOPICS.includes(t);
            return (
              <li key={t} className="rounded-xl border border-line p-3" data-topic={t}>
                <p className="font-semibold text-silver">{TOPIC_INFO[t].label}{!live && <span className="badge ml-2">Coming</span>}</p>
                <p className="text-sm text-mute">{TOPIC_INFO[t].hint}</p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2" role="group" aria-label={`${TOPIC_INFO[t].label}: channels`}>
                  {channels.map((c) => (
                    <label key={c} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
                      <input type="checkbox" disabled={!usable(c)} checked={(p.topics[t] as TopicChannels)[c] && usable(c)} onChange={(e) => setTopic(t, c, e.target.checked)} />
                      {CHANNEL_LABEL[c]}
                    </label>
                  ))}
                </div>
                {t === "daily_briefing" && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-sm text-mute" htmlFor={`${id}-bh`}>
                      <span className="block">Send at (your time)</span>
                      <select id={`${id}-bh`} className="input h-10 w-auto py-0" value={p.briefingHour} onChange={(e) => setP({ ...p, briefingHour: Number(e.target.value) })}>
                        {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
                      </select>
                    </label>
                    <fieldset className="text-sm sm:col-span-2">
                      <legend className="text-mute">Subjects in your briefing</legend>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        {BRIEFING_SUBJECTS.map((s) => (
                          <label key={s} className="flex min-h-11 items-center gap-2 sm:min-h-0">
                            <input type="checkbox" checked={p.briefingSubjects.includes(s)} onChange={(e) => setP({ ...p, briefingSubjects: e.target.checked ? [...p.briefingSubjects, s] : p.briefingSubjects.filter((x: BriefingSubject) => x !== s) })} />
                            {BRIEFING_SUBJECT_LABEL[s]}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                )}
                {t === "training_reminder" && (
                  <label className="mt-3 block text-sm text-mute" htmlFor={`${id}-tt`}>
                    <span className="block">Remind me at (your time)</span>
                    <input id={`${id}-tt`} type="time" step={300} className="input h-10 w-auto" value={p.trainingTime} onChange={(e) => setP({ ...p, trainingTime: e.target.value })} />
                  </label>
                )}
                {t === "match_reminder" && (
                  <div className="mt-3 text-sm text-mute">
                    <label htmlFor={`${id}-lead`}>
                      <span className="block">Remind me before the scheduled start</span>
                      <select id={`${id}-lead`} className="input h-10 w-auto py-0" value={p.matchLeadMinutes} onChange={(e) => setP({ ...p, matchLeadMinutes: Number(e.target.value) })}>
                        {LEADS.map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? "" : "s"}`}</option>)}
                      </select>
                    </label>
                    <p className="mt-1">Follow teams with the star on the <Link className="text-blue-2 underline" href="/esports">esports pages</Link>.</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="text-lg font-bold">Time zone</legend>
        <label className="text-sm text-mute" htmlFor={`${id}-tz`}>Used for the briefing hour, the training reminder time and what counts as &ldquo;today&rdquo;.</label>
        <div className="flex flex-wrap items-center gap-2">
          <select id={`${id}-tz`} className="input h-10 w-auto max-w-full py-0" value={p.timezone} onChange={(e) => setP({ ...p, timezone: e.target.value })}>
            {zones.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
          {deviceTz && deviceTz !== p.timezone && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setP({ ...p, timezone: deviceTz })}>Use this device&apos;s time zone ({deviceTz})</button>}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>{busy ? "Saving…" : "Save notification settings"}</button>
        <span aria-live="polite" className="text-sm">{msg && (msg.ok ? <span className="text-ok">{msg.text}</span> : <span role="alert" className="text-danger">{msg.text}</span>)}</span>
      </div>
    </form>
  );
}
