import { describe, expect, it, vi } from "vitest";
import {
  TOPICS, defaultTopicChannels, inLocalWindow, isTopic, isValidTimeZone, localDayStart, localParts, matchReminderDue, parseTime,
} from "@/lib/notify/shared";
import { effectiveChannels, PREFS_INPUT } from "@/lib/notify/prefs";
import { unsubscribeToken, verifyUnsubscribeToken } from "@/lib/notify/unsubscribe";
import { pushBody, safePushUrl, SUBSCRIPTION_INPUT } from "@/lib/notify/push";
import { notificationEmailPayload } from "@/lib/email";
import { renderEmailHtml } from "@/lib/email-template";
import { SKIP_WAITING, applyUpdate, shouldRegister, watchForUpdate, type ContainerLike, type RegistrationLike } from "@/lib/pwa/update";
import { buildBriefing, type BriefingSources } from "@/lib/notify/briefing";
import { trainingReminderText } from "@/lib/notify/jobs";
import type { MatchView } from "@/lib/esports/data";

describe("time zones and reminder windows", () => {
  it("validates IANA time zones", () => {
    expect(isValidTimeZone("Europe/Berlin")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone(42)).toBe(false);
  });

  it("computes the local day and wall-clock time", () => {
    const at = new Date("2026-12-09T23:30:00Z");
    expect(localParts(at, "UTC")).toMatchObject({ day: "2026-12-09", hour: 23, minute: 30 });
    expect(localParts(at, "Europe/Berlin")).toMatchObject({ day: "2026-12-10", hour: 0, minute: 30 });
    expect(localParts(at, "America/Los_Angeles")).toMatchObject({ day: "2026-12-09", hour: 15, minute: 30 });
    expect(localParts(at, "Asia/Kolkata")).toMatchObject({ day: "2026-12-10", hour: 5, minute: 0 });
    // Invalid zone falls back to UTC instead of throwing.
    expect(localParts(at, "Nope/Nope").day).toBe("2026-12-09");
  });

  it("finds local midnight, including on DST change days", () => {
    expect(localDayStart(new Date("2026-12-09T23:30:00Z"), "Europe/Berlin").toISOString()).toBe("2026-12-09T23:00:00.000Z");
    expect(localDayStart(new Date("2026-12-09T15:00:00Z"), "America/New_York").toISOString()).toBe("2026-12-09T05:00:00.000Z");
    // Europe/Berlin springs forward on 2027-03-28 (02:00 -> 03:00): midnight is still 23:00 UTC the day before.
    expect(localDayStart(new Date("2027-03-28T20:00:00Z"), "Europe/Berlin").toISOString()).toBe("2027-03-27T23:00:00.000Z");
    // ...and falls back on 2026-10-25: midnight was 22:00 UTC (still CEST).
    expect(localDayStart(new Date("2026-10-25T20:00:00Z"), "Europe/Berlin").toISOString()).toBe("2026-10-24T22:00:00.000Z");
  });

  it("opens a send window at the chosen local time and closes it three hours later", () => {
    const t = parseTime("18:00")!;
    expect(t).toBe(1080);
    // 18:10 in Berlin = 17:10 UTC in December.
    expect(inLocalWindow(new Date("2026-12-09T17:10:00Z"), "Europe/Berlin", t)).toBe(true);
    expect(inLocalWindow(new Date("2026-12-09T16:59:00Z"), "Europe/Berlin", t)).toBe(false);
    expect(inLocalWindow(new Date("2026-12-09T20:00:00Z"), "Europe/Berlin", t)).toBe(false); // 21:00 local: window over
    // The same instant is inside the window in UTC+0 only if it is 18:xx there.
    expect(inLocalWindow(new Date("2026-12-09T17:10:00Z"), "UTC", t)).toBe(false);
    // A late reminder never spills into the next day.
    expect(inLocalWindow(new Date("2026-12-09T00:30:00Z"), "UTC", parseTime("23:00")!)).toBe(false);
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("7:00")).toBeNull();
  });

  it("match reminders are due only inside the lead time and before the start", () => {
    const start = new Date("2026-12-09T18:00:00Z");
    expect(matchReminderDue(start, new Date("2026-12-09T17:31:00Z"), 30)).toBe(true);
    expect(matchReminderDue(start, new Date("2026-12-09T17:29:00Z"), 30)).toBe(false);
    expect(matchReminderDue(start, new Date("2026-12-09T18:00:00Z"), 30)).toBe(false);
    expect(matchReminderDue(start, new Date("2026-12-09T16:30:00Z"), 120)).toBe(true);
  });
});

describe("preference logic", () => {
  it("defaults to everything off except in-app price alerts", () => {
    for (const t of TOPICS) {
      const d = defaultTopicChannels(t);
      expect(d.email).toBe(false);
      expect(d.push).toBe(false);
      expect(d.inApp).toBe(t === "price_alert");
    }
    expect(isTopic("price_alert")).toBe(true);
    expect(isTopic("marketing")).toBe(false);
  });

  it("a channel is effective only if the master switch, the topic switch and the channel itself all allow it", () => {
    const on = { inApp: true, email: true, push: true };
    const all = { inAppEnabled: true, emailEnabled: true, pushEnabled: true };
    const facts = { emailVerified: true, pushAvailable: true, pushDevices: 1 };
    expect(effectiveChannels(all, on, facts)).toEqual(on);
    expect(effectiveChannels({ ...all, emailEnabled: false }, on, facts).email).toBe(false);
    expect(effectiveChannels(all, { ...on, email: false }, facts).email).toBe(false);
    expect(effectiveChannels(all, on, { ...facts, emailVerified: false }).email).toBe(false);
    expect(effectiveChannels(all, on, { ...facts, pushAvailable: false }).push).toBe(false);
    expect(effectiveChannels(all, on, { ...facts, pushDevices: 0 }).push).toBe(false);
    expect(effectiveChannels({ ...all, inAppEnabled: false }, on, facts).inApp).toBe(false);
  });

  it("validates the preferences form strictly", () => {
    const ok = { timezone: "Europe/Berlin", channels: { inApp: true, email: false, push: false }, topics: { daily_briefing: { inApp: true, email: true, push: false } }, briefingHour: 8, briefingSubjects: ["updates"], trainingTime: "18:30", matchLeadMinutes: 30 };
    expect(PREFS_INPUT.safeParse(ok).success).toBe(true);
    expect(PREFS_INPUT.safeParse({ ...ok, timezone: "Not/AZone" }).success).toBe(false);
    expect(PREFS_INPUT.safeParse({ ...ok, briefingHour: 24 }).success).toBe(false);
    expect(PREFS_INPUT.safeParse({ ...ok, trainingTime: "25:00" }).success).toBe(false);
    expect(PREFS_INPUT.safeParse({ ...ok, matchLeadMinutes: 1 }).success).toBe(false);
    expect(PREFS_INPUT.safeParse({ ...ok, matchLeadMinutes: 600 }).success).toBe(false);
    expect(PREFS_INPUT.safeParse({ ...ok, topics: { marketing: { inApp: true, email: true, push: true } } }).success).toBe(false);
    expect(PREFS_INPUT.safeParse({ ...ok, briefingSubjects: ["gossip"] }).success).toBe(false);
    expect(PREFS_INPUT.safeParse({ ...ok, extra: 1 }).success).toBe(false);
  });
});

describe("unsubscribe tokens", () => {
  const uid = "cmabcdefghij0123456789";
  it("round-trips a signed token", () => {
    const t = unsubscribeToken(uid, "daily_briefing");
    expect(verifyUnsubscribeToken(t)).toEqual({ userId: uid, scope: "daily_briefing" });
    expect(verifyUnsubscribeToken(unsubscribeToken(uid, "email"))).toEqual({ userId: uid, scope: "email" });
  });

  it("rejects tampered, re-targeted or malformed tokens", () => {
    const t = unsubscribeToken(uid, "daily_briefing");
    const [v, , scope, sig] = t.split(".");
    expect(verifyUnsubscribeToken(`${v}.cmzzzzzzzzzz0123456789.${scope}.${sig}`)).toBeNull(); // another user
    expect(verifyUnsubscribeToken(`${v}.${uid}.training_reminder.${sig}`)).toBeNull(); // another scope
    expect(verifyUnsubscribeToken(`${v}.${uid}.${scope}.${"0".repeat(32)}`)).toBeNull();
    expect(verifyUnsubscribeToken(`${v}.${uid}.marketing.${sig}`)).toBeNull(); // unknown scope
    expect(verifyUnsubscribeToken("")).toBeNull();
    expect(verifyUnsubscribeToken(null)).toBeNull();
    expect(verifyUnsubscribeToken(t + "x")).toBeNull();
  });

  it("depends on the server secret", () => {
    const t = unsubscribeToken(uid, "email");
    const old = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = (old ?? "") + "-rotated-for-this-test";
    try { expect(verifyUnsubscribeToken(t)).toBeNull(); } finally { process.env.SESSION_SECRET = old; }
    expect(verifyUnsubscribeToken(t)).not.toBeNull();
  });
});

describe("notification email", () => {
  const unsub = { unsubscribeUrl: "https://cs2police.com/unsubscribe?t=abc", oneClickUrl: "https://cs2police.com/api/notifications/unsubscribe?t=abc", preferencesUrl: "https://cs2police.com/dashboard?tab=notifications", label: "Daily CS2 briefing emails" };
  it("carries RFC 8058 one-click headers and unsubscribe + preferences links in both parts", () => {
    const p = notificationEmailPayload("a@example.com", "Your CS2 briefing", "Hello", unsub);
    expect(p.headers["List-Unsubscribe"]).toBe(`<${unsub.oneClickUrl}>`);
    expect(p.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(p.text).toContain(unsub.unsubscribeUrl);
    expect(p.text).toContain(unsub.preferencesUrl);
    expect(p.html).toContain("Unsubscribe from Daily CS2 briefing emails");
    expect(p.html).toContain("https://cs2police.com/unsubscribe?t=abc");
    expect(p.html).toContain("Notification settings");
  });
  it("escapes the unsubscribe label and URL in HTML", () => {
    const html = renderEmailHtml({ subject: "s", text: "t", origin: "https://cs2police.com", kind: "notification", unsubscribe: { url: "https://x/\"><script>", label: "<b>", preferencesUrl: "https://x/p" } });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>");
  });
});

describe("push payloads", () => {
  it("only opens same-site paths", () => {
    expect(safePushUrl("/esports/teams/navi")).toBe("/esports/teams/navi");
    expect(safePushUrl("https://evil.example")).toBe("/dashboard?tab=notifications");
    expect(safePushUrl("//evil.example/x")).toBe("/dashboard?tab=notifications");
    expect(safePushUrl("/x\"onload")).toBe("/dashboard?tab=notifications");
    expect(safePushUrl(undefined)).toBe("/dashboard?tab=notifications");
    const b = JSON.parse(pushBody({ title: "t".repeat(200), body: "b", url: "javascript:alert(1)" }));
    expect(b.title).toHaveLength(80);
    expect(b.url).toBe("/dashboard?tab=notifications");
  });
  it("accepts only https push-service endpoints with well-formed keys", () => {
    const keys = { p256dh: "B".repeat(87), auth: "A".repeat(22) };
    expect(SUBSCRIPTION_INPUT.safeParse({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys }).success).toBe(true);
    expect(SUBSCRIPTION_INPUT.safeParse({ endpoint: "http://fcm.googleapis.com/x", keys }).success).toBe(false);
    expect(SUBSCRIPTION_INPUT.safeParse({ endpoint: "https://localhost/x", keys }).success).toBe(false);
    expect(SUBSCRIPTION_INPUT.safeParse({ endpoint: "https://10.0.0.1/x", keys }).success).toBe(false);
    expect(SUBSCRIPTION_INPUT.safeParse({ endpoint: "https://user:pw@push.example.com/x", keys }).success).toBe(false);
    expect(SUBSCRIPTION_INPUT.safeParse({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "short", auth: "x" } }).success).toBe(false);
  });
});

describe("service-worker update protocol", () => {
  function fakes() {
    const listeners: Record<string, (() => void)[]> = {};
    const on = (t: string, fn: () => void) => { (listeners[t] ??= []).push(fn); };
    const fire = (t: string) => listeners[t]?.forEach((f) => f());
    const worker = (state: string) => {
      const ls: (() => void)[] = [];
      return { state, posted: [] as unknown[], postMessage(m: unknown) { this.posted.push(m); }, addEventListener: (_: "statechange", fn: () => void) => { ls.push(fn); }, change(s: string) { this.state = s; ls.forEach((f) => f()); } };
    };
    return { on, fire, worker };
  }

  it("announces a waiting worker only when it would replace an existing controller", () => {
    const f = fakes();
    const w = f.worker("installed");
    const seen: unknown[] = [];
    const reg: RegistrationLike = { waiting: w, installing: null, addEventListener: f.on };
    watchForUpdate(reg, { controller: {}, addEventListener: f.on }, (x) => seen.push(x));
    expect(seen).toEqual([w]);
    const first: unknown[] = [];
    watchForUpdate(reg, { controller: null, addEventListener: f.on }, (x) => first.push(x));
    expect(first).toEqual([]); // first install: nothing to announce
  });

  it("announces an update found later once it reaches 'installed'", () => {
    const f = fakes();
    const w = f.worker("installing");
    const reg = { waiting: null, installing: w as unknown as RegistrationLike["installing"], addEventListener: f.on } as RegistrationLike;
    const seen: unknown[] = [];
    watchForUpdate(reg, { controller: {}, addEventListener: f.on }, (x) => seen.push(x));
    f.fire("updatefound");
    expect(seen).toEqual([]);
    w.change("installed");
    expect(seen).toEqual([w]);
  });

  it("posts SKIP_WAITING and reloads exactly once when the new worker takes control", () => {
    const f = fakes();
    const w = f.worker("installed");
    const reload = vi.fn();
    const c: ContainerLike = { controller: {}, addEventListener: f.on };
    applyUpdate(w, c, reload);
    expect(w.posted).toEqual([SKIP_WAITING]);
    expect(SKIP_WAITING).toEqual({ type: "SKIP_WAITING" });
    expect(reload).not.toHaveBeenCalled();
    f.fire("controllerchange");
    f.fire("controllerchange");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("registers on https always, on localhost only for an opted-in production build", () => {
    expect(shouldRegister({ protocol: "https:", hostname: "cs2police.com" }, true, false)).toBe(true);
    expect(shouldRegister({ protocol: "http:", hostname: "localhost" }, true, false)).toBe(false);
    expect(shouldRegister({ protocol: "http:", hostname: "localhost" }, true, true)).toBe(true);
    expect(shouldRegister({ protocol: "http:", hostname: "localhost" }, false, true)).toBe(false);
    expect(shouldRegister({ protocol: "http:", hostname: "example.com" }, true, true)).toBe(false);
  });
});

describe("briefing builder", () => {
  const team = (id: number, name: string, score: number | null = null) => ({ id, name, acronym: null, slug: null, imageUrl: null, score, winner: false, href: null });
  const match = (id: number, a: ReturnType<typeof team>, b: ReturnType<typeof team>, status: string, at: string, tId: number | null = 1): MatchView => ({
    id, name: `${a.name} vs ${b.name}`, status, at, endAt: null, bestOf: 3, tournament: { id: tId, name: "Fixture Cup", slug: null, leagueName: null, serieName: null, tier: "a" }, opponents: [a, b], streams: [], forfeit: false, draw: false,
  });
  const empty: BriefingSources = { now: new Date("2026-12-09T08:00:00Z"), posts: [], upcoming: [], results: [], tools: [] };
  const personal = { timezone: "Europe/Berlin", subjects: ["updates", "fixtures", "results", "training", "tools", "favorites"], followedTeams: [], followedTournaments: [], trainingDays: [], recentKinds: [] };

  it("has no news when every news source is empty (training alone does not count)", () => {
    const b = buildBriefing(empty, personal);
    expect(b.hasNews).toBe(false);
    expect(b.sections.map((s) => s.id)).toEqual(["training"]);
  });

  it("respects the chosen subjects and shows times in the user's time zone", () => {
    const src: BriefingSources = { ...empty, posts: [{ title: "Release Notes", url: "https://store.steampowered.com/news/x", publishedAt: new Date("2026-12-09T01:00:00Z") }], upcoming: [match(1, team(10, "Alpha"), team(11, "Bravo"), "not_started", "2026-12-09T18:00:00.000Z")] };
    const all = buildBriefing(src, personal);
    expect(all.hasNews).toBe(true);
    expect(all.text).toContain("https://store.steampowered.com/news/x");
    expect(all.text).toContain("Alpha vs Bravo");
    expect(all.text).toMatch(/19:00 CET/); // 18:00 UTC in Berlin
    const onlyUpdates = buildBriefing(src, { ...personal, subjects: ["updates"] });
    expect(onlyUpdates.sections.map((s) => s.id)).toEqual(["updates"]);
    expect(onlyUpdates.text).not.toContain("Alpha vs Bravo");
    expect(buildBriefing(src, { ...personal, subjects: ["training"] }).hasNews).toBe(false);
  });

  it("lists matches of followed teams and tournaments first, and mentions the streak", () => {
    const src: BriefingSources = { ...empty, upcoming: [match(1, team(10, "Alpha"), team(11, "Bravo"), "not_started", "2026-12-09T18:00:00.000Z"), match(2, team(12, "Charlie"), team(13, "Delta"), "not_started", "2026-12-09T19:00:00.000Z", 77)], results: [match(3, team(10, "Alpha", 2), team(14, "Echo", 1), "finished", "2026-12-08T18:00:00.000Z")] };
    const b = buildBriefing(src, { ...personal, followedTeams: [10], followedTournaments: [77], trainingDays: ["2026-12-07", "2026-12-08"] });
    expect(b.sections[0].id).toBe("favorites");
    expect(b.sections[0].lines.join("\n")).toContain("Alpha vs Bravo");
    expect(b.sections[0].lines.join("\n")).toContain("Charlie vs Delta");
    expect(b.sections[0].lines.join("\n")).toContain("Result: Alpha 2 : Echo 1");
    expect(b.sections.find((s) => s.id === "training")!.lines.join(" ")).toContain("streak is 2 days");
  });

  it("training reminder text is streak-aware", () => {
    expect(trainingReminderText(0).subject).toMatch(/today's CS2 training/);
    expect(trainingReminderText(5).subject).toBe("Keep your 5-day training streak going");
    expect(trainingReminderText(1).body).toContain("1 day in a row");
  });
});
