import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/session";
import { getSetting, invalidateSettings, SETTING_DEFAULTS } from "@/lib/settings";
import { apiUsage, dbPing, dbStatus, jobAlerts, settingsView, discardJob, redactSecrets, resetSetting, retryJob, runScheduleNow, SCHEDULE_MIN_SEC, SETTING_META, setJobsPaused, setToolOverride, updateSchedule, updateSetting, validateSetting, type Actor } from "@/lib/admin/ops";

const actor: Actor = { id: "t-ops-actor", role: "OWNER", log: (a) => audit({ ...a, actorId: "t-ops-actor", actorRole: "OWNER" }) };
const TYPE = "t-ops.schedule";
const KEYS = ["limit.cases_per_day", "alerts.webhook_url", "flag.jobs_paused", "tools.overrides", "locales.enabled"];

async function code(p: Promise<unknown>): Promise<string | undefined> {
  try { await p; return "no-error"; } catch (e) { if (e instanceof HttpError) return e.code; throw e; }
}
const vcode = (k: string, v: unknown) => { try { validateSetting(k, v); return "ok"; } catch (e) { return (e as HttpError).code; } };

async function clean() {
  await db.job.deleteMany({ where: { type: { startsWith: "t-ops." } } });
  await db.jobSchedule.deleteMany({ where: { type: { startsWith: "t-ops." } } });
  await db.setting.deleteMany({ where: { key: { in: KEYS } } });
  invalidateSettings();
}
beforeAll(clean);
afterAll(async () => { await clean(); await db.$disconnect(); });

describe("settings validation", () => {
  it("has typed metadata for every default", () => {
    expect(Object.keys(SETTING_META).sort()).toEqual(Object.keys(SETTING_DEFAULTS).sort());
    for (const [k, v] of Object.entries(SETTING_DEFAULTS)) expect(vcode(k, v), k).toBe("ok");
  });
  it("rejects wrong types", () => {
    expect(vcode("flag.reporting", "true")).toBe("validation");
    expect(vcode("flag.reporting", 1)).toBe("validation");
    expect(vcode("limit.cases_per_day", "10")).toBe("validation");
    expect(vcode("limit.cases_per_day", 2.5)).toBe("validation");
    expect(vcode("payments.currencies", "btc")).toBe("validation");
    expect(vcode("payments.currencies", ["BTC"])).toBe("validation");
    expect(vcode("legal.updated", "06/12/2026")).toBe("validation");
    expect(vcode("no.such.key", 1)).toBe("not_found");
  });
  it("rejects out-of-range values", () => {
    expect(vcode("limit.cases_per_day", 0)).toBe("validation");
    expect(vcode("limit.cases_per_day", 100000)).toBe("validation");
    expect(vcode("price.enhanced_report_cents", -1)).toBe("validation");
    expect(vcode("retention.evidence_days", 9999)).toBe("validation");
    expect(vcode("locales.enabled", ["de"])).toBe("validation"); // "en" must stay
    expect(vcode("locales.enabled", ["en", "xx"])).toBe("validation");
    expect(vcode("locales.enabled", ["en", "de"])).toBe("ok");
  });
  it("only accepts https alert webhooks on allowed hosts", () => {
    expect(vcode("alerts.webhook_url", "")).toBe("ok");
    expect(vcode("alerts.webhook_url", "https://discord.com/api/webhooks/1/abc")).toBe("ok");
    expect(vcode("alerts.webhook_url", "https://hooks.slack.com/services/T/B/x")).toBe("ok");
    expect(vcode("alerts.webhook_url", "http://discord.com/api/webhooks/1/abc")).toBe("validation");
    expect(vcode("alerts.webhook_url", "https://evil.example/hook")).toBe("validation");
    expect(vcode("alerts.webhook_url", "https://discord.com.evil.example/hook")).toBe("validation");
    expect(vcode("alerts.webhook_url", "https://user:pw@discord.com/x")).toBe("validation");
    expect(vcode("alerts.email", "not-an-email")).toBe("validation");
  });
  it("stores a valid change and audits before/after; invalid input changes nothing", async () => {
    expect(await code(updateSetting("limit.cases_per_day", 0, actor))).toBe("validation");
    expect(await getSetting("limit.cases_per_day")).toBe(10);
    const marker = `t-ops-${Date.now()}`;
    const r = await updateSetting("limit.cases_per_day", 25, actor, marker);
    expect(r.changed).toBe(true);
    expect(await getSetting("limit.cases_per_day")).toBe(25);
    const log = await db.auditLog.findFirstOrThrow({ where: { action: "setting.update", subjectId: "limit.cases_per_day", reason: marker } });
    expect(log).toMatchObject({ actorId: "t-ops-actor", before: { value: 10 }, after: { value: 25 } });
    expect((await updateSetting("limit.cases_per_day", 25, actor)).changed).toBe(false); // no-op is not audited twice
    const reset = await resetSetting("limit.cases_per_day", actor, marker);
    expect(reset.changed).toBe(true);
    expect(await getSetting("limit.cases_per_day")).toBe(10);
    expect(await db.auditLog.count({ where: { action: "setting.reset", subjectId: "limit.cases_per_day", reason: marker } })).toBe(1);
  });
  it("never writes a webhook URL to the audit log in full", async () => {
    const marker = `t-ops-hook-${Date.now()}`;
    await updateSetting("alerts.webhook_url", "https://discord.com/api/webhooks/123/supersecrettoken", actor, marker);
    const log = await db.auditLog.findFirstOrThrow({ where: { action: "setting.update", reason: marker } });
    expect(JSON.stringify(log.after)).not.toContain("supersecrettoken".slice(0, 10));
  });
  it("stores tool overrides per slug and rejects unknown tools", async () => {
    expect(await code(setToolOverride("no-such-tool", { disabled: true }, actor))).toBe("not_found");
    await setToolOverride("edpi-calculator", { disabled: true, notice: "Under maintenance" }, actor);
    expect((await getSetting("tools.overrides"))["edpi-calculator"]).toEqual({ disabled: true, notice: "Under maintenance" });
    await setToolOverride("edpi-calculator", { disabled: false, notice: "" }, actor);
    expect((await getSetting("tools.overrides"))["edpi-calculator"]).toBeUndefined();
  });
});

describe("jobs", () => {
  it("re-queues a DEAD job on retry and audits it", async () => {
    const j = await db.job.create({ data: { type: "t-ops.dead", status: "DEAD", attempts: 5, lastError: "boom", finishedAt: new Date(), runAt: new Date(Date.now() + 3600_000), lockedBy: "w-x", lockedAt: new Date() } });
    const before = Date.now();
    const r = await retryJob(j.id, actor);
    expect(r).toMatchObject({ status: "QUEUED", attempts: 0, finishedAt: null, lockedBy: null });
    expect(r.runAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(r.runAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(r.lastError).toBe("boom"); // kept for diagnosis until the next run
    expect(await db.auditLog.count({ where: { action: "job.retry", subjectId: j.id } })).toBe(1);
    expect(await code(retryJob(j.id, actor))).toBe("bad_state"); // already queued
    expect(await code(retryJob("missing-id", actor))).toBe("not_found");
  });
  it("discards only dead-letter jobs", async () => {
    const dead = await db.job.create({ data: { type: "t-ops.dead", status: "DEAD" } });
    const queued = await db.job.create({ data: { type: "t-ops.queued", status: "QUEUED" } });
    expect((await discardJob(dead.id, actor)).status).toBe("DISCARDED");
    expect(await code(discardJob(queued.id, actor))).toBe("bad_state");
  });
  it("enforces the schedule interval minimum", async () => {
    await db.jobSchedule.create({ data: { type: TYPE, intervalSec: 600 } });
    expect(SCHEDULE_MIN_SEC).toBe(60);
    expect(await code(updateSchedule(TYPE, { intervalSec: 59 }, actor))).toBe("validation");
    expect(await code(updateSchedule(TYPE, { intervalSec: 0 }, actor))).toBe("validation");
    expect(await code(updateSchedule(TYPE, { intervalSec: 90.5 }, actor))).toBe("validation");
    expect(await code(updateSchedule(TYPE, { intervalSec: 99999999 }, actor))).toBe("validation");
    expect((await db.jobSchedule.findUniqueOrThrow({ where: { type: TYPE } })).intervalSec).toBe(600);
    const s = await updateSchedule(TYPE, { intervalSec: 60, enabled: false }, actor);
    expect(s).toMatchObject({ intervalSec: 60, enabled: false });
    expect(await code(updateSchedule("t-ops.missing", { intervalSec: 120 }, actor))).toBe("not_found");
  });
  it("run-now is idempotent within the same minute", async () => {
    // Avoid straddling a minute boundary between the two calls.
    if (new Date().getSeconds() > 55) await new Promise((r) => setTimeout(r, 6000));
    const a = await runScheduleNow(TYPE, actor);
    const b = await runScheduleNow(TYPE, actor);
    expect(a.queued).toBe(true);
    expect(b.queued).toBe(false);
    expect(await db.job.count({ where: { type: TYPE } })).toBe(1);
  });
  it("pauses and resumes all jobs through the flag", async () => {
    expect(await setJobsPaused(true, actor)).toBe(true);
    expect(await getSetting("flag.jobs_paused")).toBe(true);
    expect(await setJobsPaused(false, actor)).toBe(false);
    expect(await getSetting("flag.jobs_paused")).toBe(false);
  });
  it("redacts anything that looks like a key or token", () => {
    const out = redactSecrets({ apiKey: "abc", nested: { token: "t", ok: "plain text" }, url: "https://api.example.com/x?key=SECRET123&format=json", auth: "Bearer abcdefghijklmnop", hex: "deadbeefdeadbeefdeadbeefdeadbeef" }) as Record<string, unknown>;
    expect(out.apiKey).toBe("[redacted]");
    expect(out.nested).toEqual({ token: "[redacted]", ok: "plain text" });
    expect(out.url).toBe("https://api.example.com/x?key=[redacted]&format=json");
    expect(out.auth).toBe("Bearer [redacted]");
    expect(out.hex).toBe("[redacted]");
  });
});

describe("system and settings views", () => {
  it("reads database status, usage, alerts and the settings view without exposing the webhook URL", async () => {
    expect((await dbPing()).ok).toBe(true);
    const s = await dbStatus();
    expect(s.sizeBytes).toBeGreaterThan(0);
    expect(s.lastMigration?.name).toMatch(/^\d{14}_/);
    expect(s.tables.every((t) => typeof t.rows === "number")).toBe(true);
    expect((await apiUsage(14)).days).toHaveLength(14);
    const a = await jobAlerts();
    expect(typeof a.dead).toBe("number");
    await updateSetting("alerts.webhook_url", "https://discord.com/api/webhooks/123/anothersecrettoken", actor);
    const view = await settingsView();
    expect(view).toHaveLength(Object.keys(SETTING_DEFAULTS).length);
    const hook = view.find((v) => v.key === "alerts.webhook_url")!;
    expect(hook.isSet).toBe(true);
    expect(JSON.stringify(view)).not.toContain("anothersecret");
  });
});
