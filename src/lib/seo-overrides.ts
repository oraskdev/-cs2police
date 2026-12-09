import { Prisma, type SeoOverride } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { vetProposal } from "./seo-autopilot";
import { gscClient, searchRows } from "./admin/gsc";
import { exportMap } from "./seo-overrides-core";

export { exportMap };

/**
 * Reviewed title/description changes with history, quality gates, measurement and rollback.
 *
 * Lifecycle: PROPOSED → APPLIED (exported into the next build) → LIVE (the live page shows it) → kept, or
 * ROLLED_BACK (by an admin, or automatically when click-through clearly fell after 28 days). REJECTED proposals
 * stay in the history. Nothing here promises rankings: the evaluation only compares Search Console's own numbers.
 */

const DAY = 86_400_000;
export const EVALUATE_AFTER_DAYS = 28;
export const MIN_IMPRESSIONS_TO_JUDGE = 100;
export const ROLLBACK_CTR_RATIO = 0.8;

export type Metrics = { clicks: number; impressions: number; ctr: number; position: number; from: string; to: string };
export type GateResult = { ok: true; title: string; description: string } | { ok: false; reason: string };

/** Pure: the quality gate every change must pass, whoever proposed it. */
export function qualityGate(c: { title: string; description: string }, ctx: { current?: { title?: string | null; description?: string | null }; otherTitles: string[]; otherDescriptions: string[] }): GateResult {
  const v = vetProposal(c);
  if (!v) return { ok: false, reason: "Title must be 25–62 characters, description 90–160, with no promise of bans, guarantees or Valve affiliation." };
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const strip = (s: string) => norm(s.replace(/\s*\|\s*CS2Police\s*$/i, ""));
  if (ctx.current?.title && strip(ctx.current.title) === strip(v.title) && ctx.current.description && norm(ctx.current.description) === norm(v.description)) return { ok: false, reason: "Identical to the current title and description." };
  if (ctx.otherTitles.some((t) => strip(t) === strip(v.title))) return { ok: false, reason: "Another page already uses this title; titles must stay unique." };
  if (ctx.otherDescriptions.some((d) => norm(d) === norm(v.description))) return { ok: false, reason: "Another page already uses this description." };
  if (/(.)\1{4,}|[!?]{2,}|\b[A-Z]{6,}\b/.test(v.title)) return { ok: false, reason: "Title looks like clickbait (repeated characters, shouting or stacked punctuation)." };
  return { ok: true, ...v };
}

/** Pure: decides what to do with a live change once enough time has passed. Only Search Console's numbers count. */
export function evaluateChange(baseline: Metrics | null, after: Metrics | null): { verdict: "keep" | "rollback" | "inconclusive"; reason: string } {
  if (!baseline || !after) return { verdict: "inconclusive", reason: "No Search Console data for one of the two periods." };
  if (baseline.impressions < MIN_IMPRESSIONS_TO_JUDGE || after.impressions < MIN_IMPRESSIONS_TO_JUDGE) return { verdict: "inconclusive", reason: `Fewer than ${MIN_IMPRESSIONS_TO_JUDGE} impressions in a period; too little data to judge, so the change is kept.` };
  const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
  if (baseline.ctr > 0 && after.ctr < baseline.ctr * ROLLBACK_CTR_RATIO) return { verdict: "rollback", reason: `Click-through fell from ${pct(baseline.ctr)} to ${pct(after.ctr)} (more than ${Math.round((1 - ROLLBACK_CTR_RATIO) * 100)}% lower).` };
  return { verdict: "keep", reason: `Click-through ${pct(baseline.ctr)} → ${pct(after.ctr)}; average position ${baseline.position.toFixed(1)} → ${after.position.toFixed(1)}.` };
}

async function pageMetrics(path: string): Promise<Metrics | null> {
  const c = await gscClient().catch(() => null);
  if (!c) return null;
  const rows = await searchRows(c, ["page"], 28, 5000).catch(() => []);
  const end = new Date(Date.now() - DAY), start = new Date(end.getTime() - 27 * DAY);
  const url = `${env.origin}${path === "/" ? "/" : path}`;
  const r = rows.find((x) => x.keys?.[0] === url || x.keys?.[0] === `${env.origin}${path}`);
  return r ? { clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position, from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) } : { clicks: 0, impressions: 0, ctr: 0, position: 0, from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

async function gateContext(path: string) {
  const [self, others] = await Promise.all([
    db.seoUrlStatus.findFirst({ where: { path }, select: { title: true, description: true } }),
    db.seoUrlStatus.findMany({ where: { path: { not: path }, inSitemap: true }, select: { title: true, description: true } }),
  ]);
  const pending = await db.seoOverride.findMany({ where: { path: { not: path }, status: { in: ["APPLIED", "LIVE"] } }, select: { title: true, description: true } });
  return {
    current: self ?? undefined,
    otherTitles: [...others, ...pending].map((o) => o.title).filter((t): t is string => !!t),
    otherDescriptions: [...others, ...pending].map((o) => o.description).filter((d): d is string => !!d),
  };
}

export class OverrideError extends Error {}

export async function proposeOverride(input: { path: string; title: string; description: string; source: "ai" | "manual" | "auto"; actionId?: string; createdBy?: string }) {
  if (!input.path.startsWith("/") || input.path.length > 300) throw new OverrideError("Invalid path.");
  const known = await db.seoUrlStatus.findFirst({ where: { path: input.path, inSitemap: true } });
  if (!known) throw new OverrideError("Only pages listed in the sitemap can be changed.");
  if (known.noindex) throw new OverrideError("The page is noindex; changing its title has no search effect.");
  const ctx = await gateContext(input.path);
  const g = qualityGate(input, ctx);
  if (!g.ok) throw new OverrideError(g.reason);
  const baseline = await pageMetrics(input.path);
  return db.seoOverride.create({
    data: {
      path: input.path, title: g.title, description: g.description, prevTitle: known.title, prevDescription: known.description,
      source: input.source, actionId: input.actionId ?? null, createdBy: input.createdBy ?? null,
      ...(baseline ? { baseline: baseline as unknown as Prisma.InputJsonValue } : {}),
    },
  });
}

export async function applyOverride(id: string, by?: string) {
  const o = await db.seoOverride.findUnique({ where: { id } });
  if (!o) throw new OverrideError("Change not found.");
  if (o.status !== "PROPOSED") throw new OverrideError(`Only proposed changes can be applied (this one is ${o.status}).`);
  const g = qualityGate(o, await gateContext(o.path));
  if (!g.ok) throw new OverrideError(`No longer passes the quality gate: ${g.reason}`);
  const now = new Date();
  await db.$transaction([
    db.seoOverride.updateMany({ where: { path: o.path, status: { in: ["APPLIED", "LIVE"] } }, data: { status: "ROLLED_BACK", rolledBackAt: now, reason: "Replaced by a newer change." } }),
    db.seoOverride.update({ where: { id }, data: { status: "APPLIED", appliedAt: now, createdBy: o.createdBy ?? by ?? null } }),
  ]);
  return db.seoOverride.findUniqueOrThrow({ where: { id } });
}

export async function rollbackOverride(id: string, reason: string) {
  const o = await db.seoOverride.findUnique({ where: { id } });
  if (!o) throw new OverrideError("Change not found.");
  if (o.status !== "APPLIED" && o.status !== "LIVE") throw new OverrideError(`Only applied or live changes can be rolled back (this one is ${o.status}).`);
  return db.seoOverride.update({ where: { id }, data: { status: "ROLLED_BACK", rolledBackAt: new Date(), reason: reason.slice(0, 500) } });
}

export async function rejectOverride(id: string, reason: string) {
  const o = await db.seoOverride.findUnique({ where: { id } });
  if (!o || o.status !== "PROPOSED") throw new OverrideError("Only proposed changes can be rejected.");
  return db.seoOverride.update({ where: { id }, data: { status: "REJECTED", reason: reason.slice(0, 500) } });
}

/** Applied or rolled-back changes only reach the HTML on the next build. Triggers one if a deploy hook is set. */
export async function publishNow(): Promise<{ triggered: boolean; detail: string }> {
  const hook = env.renderDeployHookUrl;
  if (!hook) return { triggered: false, detail: "No deploy hook is configured (RENDER_DEPLOY_HOOK_URL); changes go live with the next deploy." };
  const res = await fetch(hook, { method: "POST", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return res && res.ok ? { triggered: true, detail: "A new deploy was started; changes go live when it finishes." } : { triggered: false, detail: `The deploy hook did not accept the request${res ? ` (HTTP ${res.status})` : ""}.` };
}

/** Pending = the build does not match the database yet. */
export function pendingPublish(rows: Pick<SeoOverride, "path" | "title" | "description" | "status" | "appliedAt">[], built: Record<string, { title: string; description: string }>): number {
  const want = exportMap(rows);
  const keys = new Set([...Object.keys(want), ...Object.keys(built)]);
  let n = 0;
  for (const k of keys) if (want[k]?.title !== built[k]?.title || want[k]?.description !== built[k]?.description) n++;
  return n;
}

/**
 * Called by the autopilot after each live audit:
 * - APPLIED changes whose title now shows on the live page become LIVE (measurement starts);
 * - LIVE changes older than 28 days are evaluated against their baseline and rolled back if CTR clearly fell;
 * - when the owner has turned auto-apply on, vetted AI suggestions for low-CTR pages are applied (bounded per week).
 */
export async function reconcileOverrides(opts: { autoApply: boolean; perWeek: number; pages: { path: string; clicks: number; impressions: number; ctr: number; position: number }[] }): Promise<string[]> {
  const notes: string[] = [];
  const now = new Date();
  const applied = await db.seoOverride.findMany({ where: { status: "APPLIED" } });
  for (const o of applied) {
    const live = await db.seoUrlStatus.findFirst({ where: { path: o.path }, select: { title: true, auditedAt: true } });
    if (live?.title && live.auditedAt && live.auditedAt > (o.appliedAt ?? now) && live.title.trim() === o.title.trim()) {
      await db.seoOverride.update({ where: { id: o.id }, data: { status: "LIVE", liveAt: now, evaluateAfter: new Date(now.getTime() + EVALUATE_AFTER_DAYS * DAY) } });
      notes.push(`Title change for ${o.path} confirmed on the live page; measuring for ${EVALUATE_AFTER_DAYS} days`);
    }
  }
  const due = await db.seoOverride.findMany({ where: { status: "LIVE", evaluation: { equals: Prisma.DbNull }, evaluateAfter: { lte: now } } });
  for (const o of due) {
    const r = opts.pages.find((p) => p.path === o.path);
    const end = new Date(now.getTime() - DAY), start = new Date(end.getTime() - 27 * DAY);
    const after: Metrics | null = opts.pages.length ? { clicks: r?.clicks ?? 0, impressions: r?.impressions ?? 0, ctr: r?.ctr ?? 0, position: r?.position ?? 0, from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) } : null;
    if (!after) continue; // Search Console unavailable this run: try again next time.
    const e = evaluateChange(o.baseline as Metrics | null, after);
    await db.seoOverride.update({
      where: { id: o.id },
      data: {
        evaluation: { ...e, after, at: now.toISOString() } as unknown as Prisma.InputJsonValue,
        ...(e.verdict === "rollback" ? { status: "ROLLED_BACK", rolledBackAt: now, reason: `Automatic rollback: ${e.reason}` } : {}),
      },
    });
    notes.push(e.verdict === "rollback" ? `Rolled back the title change on ${o.path}: ${e.reason}` : `Evaluated ${o.path}: ${e.verdict} (${e.reason})`);
  }
  if (opts.autoApply) {
    const since = new Date(now.getTime() - 7 * DAY);
    let budget = opts.perWeek - (await db.seoOverride.count({ where: { source: "auto", appliedAt: { gte: since } } }));
    if (budget > 0) {
      const actions = await db.seoAction.findMany({ where: { status: "OPEN", kind: { in: ["low_ctr", "query_not_in_title"] } }, orderBy: { updatedAt: "desc" }, take: 50 });
      for (const a of actions) {
        if (budget <= 0) break;
        const s = (a.data as { suggestion?: { title: string; description: string } } | null)?.suggestion;
        if (!s) continue;
        const recent = await db.seoOverride.findFirst({ where: { path: a.path, OR: [{ status: { in: ["PROPOSED", "APPLIED", "LIVE"] } }, { rolledBackAt: { gte: new Date(now.getTime() - 60 * DAY) } }] } });
        if (recent) continue; // one change at a time per page, and never retry a rolled-back page for 60 days
        try {
          const o = await proposeOverride({ path: a.path, title: s.title, description: s.description, source: "auto", actionId: a.id, createdBy: "autopilot" });
          await applyOverride(o.id, "autopilot");
          budget--;
          notes.push(`Auto-applied a vetted title/description for ${a.path} (live after the next deploy)`);
        } catch (e) {
          notes.push(`Skipped auto-apply for ${a.path}: ${e instanceof Error ? e.message : "error"}`);
        }
      }
    }
  }
  return notes;
}
