import { PREFIXED_LOCALES } from "@/i18n/config";
import { z } from "zod";
import type { ContentItem, Prisma, Redirect } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { HttpError } from "../session";
import { wordCount } from "../content";
import { slugify } from "../news";
import { enqueue } from "../jobs/queue";
import { getSetting } from "../settings";
import type { AuditInput } from "../audit";
import { ALL_TOOLS } from "@/tools/registry";

/** Who is acting. `log` writes the audit record (the admin route passes its own; tests pass one built on `audit()`). */
export type Actor = { id: string; role: string; log: (a: Omit<AuditInput, "actorId" | "actorRole" | "ipHash">) => Promise<void> };

export const CONTENT_TYPES = ["NEWS", "GUIDE", "PAGE"] as const;
export const CONTENT_STATUSES = ["DRAFT", "REVIEW", "PUBLISHED", "UNPUBLISHED"] as const;
export const PLANNED_LOCALES = [...PREFIXED_LOCALES, "pt-br", "zh-cn"] as const;
export const PUBLISH_RULES = { descMin: 80, descMax: 170, minWords: 120 } as const;

export async function localeOptions(): Promise<{ code: string; enabled: boolean }[]> {
  const enabled = await getSetting("locales.enabled");
  const all = [...new Set([...enabled, "en", ...PLANNED_LOCALES])];
  return all.map((code) => ({ code, enabled: enabled.includes(code) }));
}

export function publicPath(c: Pick<ContentItem, "type" | "slug">): string {
  return c.type === "NEWS" ? `/news/${c.slug}` : c.type === "GUIDE" ? `/guides/${c.slug}` : `/${c.slug}`;
}
export function canonicalUrl(c: Pick<ContentItem, "type" | "slug" | "canonicalOverride">): string {
  return c.canonicalOverride || `${env.origin}${publicPath(c)}`;
}

const optUrl = z.string().trim().max(500).refine((v) => v === "" || /^https:\/\/[^\s]+$/i.test(v), "must be an https:// URL").transform((v) => v || null);
const optDate = z.string().trim().max(40).refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "invalid date").transform((v) => (v ? new Date(v) : null));

export const ContentInput = z.object({
  type: z.enum(CONTENT_TYPES),
  title: z.string().trim().min(3, "title is too short").max(110),
  slug: z.string().trim().max(90).default(""),
  locale: z.string().trim().toLowerCase().regex(/^[a-z]{2}(-[a-z]{2})?$/, "invalid locale").default("en"),
  description: z.string().trim().max(300).default(""),
  body: z.string().max(100_000).default(""),
  category: z.string().trim().max(60).default("").transform((v) => v || null),
  sourceUrl: optUrl.default(null),
  sourceName: z.string().trim().max(120).default("").transform((v) => v || null),
  sourcePublishedAt: optDate.default(null),
  canonicalOverride: optUrl.default(null),
  noindex: z.boolean().default(false),
  scheduledFor: optDate.default(null),
  /** Version note; mandatory (correction note) when the item is currently published. */
  note: z.string().trim().max(500).default(""),
});
export type ContentInputT = z.infer<typeof ContentInput>;

function parse<T extends z.ZodType>(schema: T, raw: unknown): z.infer<T> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
  return r.data;
}

const snapshot = (c: ContentItem) => ({ title: c.title, slug: c.slug, locale: c.locale, type: c.type, status: c.status, version: c.version, description: c.description, bodyWords: wordCount(c.body), category: c.category, sourceUrl: c.sourceUrl, sourceName: c.sourceName, noindex: c.noindex, canonicalOverride: c.canonicalOverride, scheduledFor: c.scheduledFor, publishedAt: c.publishedAt, outdatedFlag: c.outdatedFlag });

function uniqueGuard(e: unknown): never {
  if (String(e).includes("Unique constraint")) throw new HttpError(409, "Another item already uses this type + slug + locale.", "conflict");
  throw e;
}

export async function createContent(raw: unknown, actor: Actor): Promise<ContentItem> {
  const d = parse(ContentInput, raw);
  const slug = slugify(d.slug || d.title);
  const { note, ...fields } = d;
  try {
    const item = await db.$transaction(async (tx) => {
      const c = await tx.contentItem.create({ data: { ...fields, slug, status: "DRAFT", authorId: actor.id, version: 1 } });
      await tx.contentVersion.create({ data: { contentId: c.id, version: 1, title: c.title, description: c.description, body: c.body, note: note || "Created", editedById: actor.id } });
      return c;
    });
    await actor.log({ action: "content.create", subjectType: "ContentItem", subjectId: item.id, after: snapshot(item) });
    return item;
  } catch (e) { uniqueGuard(e); }
}

/** Saves an edit: bumps `version` and stores a `ContentVersion`. Editing a published item needs a correction note. */
export async function saveContent(id: string, raw: unknown, actor: Actor): Promise<ContentItem> {
  const before = await db.contentItem.findUnique({ where: { id } });
  if (!before) throw new HttpError(404, "Content item not found.", "not_found");
  const d = parse(ContentInput, raw);
  if (before.status === "PUBLISHED" && d.note.length < 5) throw new HttpError(400, "This item is published: a correction note (at least 5 characters) is required and is shown in the version history.", "correction_note_required");
  if (before.status === "PUBLISHED") {
    const issues = publishIssues({ ...before, ...d }, { aiVerified: true });
    if (issues.length) throw new HttpError(400, `A published item must keep meeting the publish rules: ${issues.join("; ")}.`, "publish_gate");
  }
  const slug = slugify(d.slug || d.title);
  const { note, ...fields } = d;
  try {
    const item = await db.$transaction(async (tx) => {
      const c = await tx.contentItem.update({ where: { id }, data: { ...fields, slug, version: { increment: 1 } } });
      await tx.contentVersion.create({ data: { contentId: id, version: c.version, title: c.title, description: c.description, body: c.body, note: note ? (before.status === "PUBLISHED" ? `Correction: ${note}` : note) : null, editedById: actor.id } });
      return c;
    });
    await actor.log({ action: before.status === "PUBLISHED" ? "content.correct" : "content.update", subjectType: "ContentItem", subjectId: id, before: snapshot(before), after: snapshot(item), reason: note || undefined });
    return item;
  } catch (e) { uniqueGuard(e); }
}

type Gate = Pick<ContentItem, "type" | "title" | "description" | "body" | "sourceUrl" | "sourceName" | "sourcePublishedAt" | "aiGenerated">;

/** The publish gate. Returns human-readable blocking issues; an empty list means the item may be published. */
export function publishIssues(c: Gate, opts: { aiVerified?: boolean } = {}): string[] {
  const issues: string[] = [];
  if (c.title.trim().length < 10) issues.push("title is shorter than 10 characters");
  const dl = c.description.trim().length;
  if (dl < PUBLISH_RULES.descMin || dl > PUBLISH_RULES.descMax) issues.push(`description must be ${PUBLISH_RULES.descMin}–${PUBLISH_RULES.descMax} characters (currently ${dl})`);
  const words = wordCount(c.body);
  if (words < PUBLISH_RULES.minWords) issues.push(`body must be at least ${PUBLISH_RULES.minWords} words (currently ${words})`);
  if (c.type === "NEWS") {
    if (!c.sourceUrl?.trim()) issues.push("news needs a source URL");
    if (!c.sourceName?.trim()) issues.push("news needs a source name");
    if (!c.sourcePublishedAt) issues.push("news needs the source publication date");
  }
  if (c.aiGenerated && !opts.aiVerified) issues.push("AI-generated draft: confirm “I verified this against the source” before publishing");
  return issues;
}

export const TRANSITIONS = ["submit", "publish", "unpublish", "to_draft"] as const;
export type Transition = (typeof TRANSITIONS)[number];
const ALLOWED: Record<Transition, string[]> = { submit: ["DRAFT", "UNPUBLISHED"], publish: ["DRAFT", "REVIEW", "UNPUBLISHED"], unpublish: ["PUBLISHED"], to_draft: ["REVIEW", "UNPUBLISHED"] };

/** Workflow: draft → review → published → unpublished. Publishing is gated and enqueues social drafts once per item. */
export async function transitionContent(id: string, action: Transition, actor: Actor, opts: { aiVerified?: boolean; canPublish: boolean; reason?: string }): Promise<ContentItem> {
  const c = await db.contentItem.findUnique({ where: { id } });
  if (!c) throw new HttpError(404, "Content item not found.", "not_found");
  if (!ALLOWED[action].includes(c.status)) throw new HttpError(409, `Cannot ${action.replace("_", " ")} an item that is ${c.status}.`, "bad_state");
  const now = new Date();
  let data: Prisma.ContentItemUpdateInput;
  if (action === "publish" || action === "unpublish") {
    if (!opts.canPublish) throw new HttpError(403, "Publishing requires the content.publish permission.", "forbidden");
  }
  if (action === "publish") {
    const issues = publishIssues(c, { aiVerified: opts.aiVerified });
    if (issues.length) throw new HttpError(400, `Cannot publish: ${issues.join("; ")}.`, "publish_gate");
    const prov = (c.provenance && typeof c.provenance === "object" && !Array.isArray(c.provenance) ? c.provenance : {}) as Record<string, unknown>;
    data = {
      status: "PUBLISHED", publishedAt: c.publishedAt ?? now, outdatedFlag: null, reviewerId: actor.id,
      ...(c.aiGenerated ? { provenance: { ...prov, reviewedBy: actor.id, reviewedAt: now.toISOString() } as Prisma.InputJsonValue } : {}),
    };
  } else if (action === "unpublish") data = { status: "UNPUBLISHED" };
  else if (action === "submit") data = { status: "REVIEW" };
  else data = { status: "DRAFT" };
  const after = await db.contentItem.update({ where: { id }, data });
  if (action === "publish") await enqueue("social.draft", { contentId: id }, { idempotencyKey: `social:${id}` });
  await actor.log({ action: `content.${action}`, subjectType: "ContentItem", subjectId: id, before: { status: c.status, publishedAt: c.publishedAt, outdatedFlag: c.outdatedFlag }, after: { status: after.status, publishedAt: after.publishedAt, outdatedFlag: after.outdatedFlag }, reason: opts.reason });
  return after;
}

/** Rollback never rewrites history: it creates a new version that copies the chosen one. */
export async function rollbackContent(id: string, toVersion: number, actor: Actor, note?: string): Promise<ContentItem> {
  const c = await db.contentItem.findUnique({ where: { id } });
  if (!c) throw new HttpError(404, "Content item not found.", "not_found");
  const v = await db.contentVersion.findFirst({ where: { contentId: id, version: toVersion } });
  if (!v) throw new HttpError(404, `Version ${toVersion} does not exist for this item.`, "not_found");
  if (v.version === c.version) throw new HttpError(409, "That is already the current version.", "bad_state");
  if (c.status === "PUBLISHED") {
    const issues = publishIssues({ ...c, title: v.title, description: v.description, body: v.body }, { aiVerified: true });
    if (issues.length) throw new HttpError(400, `Version ${toVersion} does not meet the publish rules (${issues.join("; ")}). Unpublish first.`, "publish_gate");
  }
  const after = await db.$transaction(async (tx) => {
    const u = await tx.contentItem.update({ where: { id }, data: { title: v.title, description: v.description, body: v.body, version: { increment: 1 } } });
    await tx.contentVersion.create({ data: { contentId: id, version: u.version, title: v.title, description: v.description, body: v.body, note: `Rollback to v${toVersion}${note ? `: ${note}` : ""}`, editedById: actor.id } });
    return u;
  });
  await actor.log({ action: "content.rollback", subjectType: "ContentItem", subjectId: id, before: { version: c.version, title: c.title }, after: { version: after.version, title: after.title, restoredFrom: toVersion }, reason: note });
  return after;
}

/** Creates a DRAFT copy for another locale (same type + slug). Locales that are not enabled are never indexed. */
export async function createTranslation(id: string, localeRaw: string, actor: Actor): Promise<ContentItem> {
  const c = await db.contentItem.findUnique({ where: { id } });
  if (!c) throw new HttpError(404, "Content item not found.", "not_found");
  const locale = String(localeRaw ?? "").toLowerCase();
  const allowed = (await localeOptions()).map((l) => l.code);
  if (!allowed.includes(locale)) throw new HttpError(400, "Unknown locale.", "validation");
  if (locale === c.locale) throw new HttpError(400, "The translation must use a different locale.", "validation");
  try {
    const item = await db.$transaction(async (tx) => {
      const t = await tx.contentItem.create({
        data: { type: c.type, slug: c.slug, locale, title: c.title, description: c.description, body: c.body, status: "DRAFT", category: c.category, sourceUrl: c.sourceUrl, sourceName: c.sourceName, sourcePublishedAt: c.sourcePublishedAt, sourceHash: c.sourceHash, authorId: actor.id, provenance: { translatedFrom: c.id, sourceLocale: c.locale, sourceVersion: c.version } },
      });
      await tx.contentVersion.create({ data: { contentId: t.id, version: 1, title: t.title, description: t.description, body: t.body, note: `Translation draft created from ${c.locale} v${c.version} (untranslated copy)`, editedById: actor.id } });
      return t;
    });
    await actor.log({ action: "content.translate", subjectType: "ContentItem", subjectId: item.id, after: { from: c.id, locale } });
    return item;
  } catch (e) {
    if (String(e).includes("Unique constraint")) throw new HttpError(409, `A ${locale} version of this item already exists.`, "conflict");
    throw e;
  }
}

// ——— Line diff (LCS) for version history ———
export type DiffLine = { op: "same" | "add" | "del"; text: string };

export function lineDiff(a: string, b: string): DiffLine[] {
  const x = a.split("\n"), y = b.split("\n");
  // Guard against pathological sizes: fall back to a plain replace.
  if (x.length * y.length > 4_000_000) return [...x.map((text) => ({ op: "del" as const, text })), ...y.map((text) => ({ op: "add" as const, text }))];
  const n = x.length, m = y.length;
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { out.push({ op: "same", text: x[i] }); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) out.push({ op: "del", text: x[i++] });
    else out.push({ op: "add", text: y[j++] });
  }
  while (i < n) out.push({ op: "del", text: x[i++] });
  while (j < m) out.push({ op: "add", text: y[j++] });
  return out;
}

// ——— Redirects ———
const pathRule = z.string().trim().min(1).max(300).regex(/^\/[^\s?#]*$/, "must start with “/” and contain no spaces, query or fragment");
export const RedirectInput = z.object({ fromPath: pathRule, toPath: z.string().trim().max(300).optional().nullable(), status: z.union([z.literal(301), z.literal(410)]) });

const normPath = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") || "/" : p);

/**
 * Pure validation against the existing rule set:
 * lowercase source starting with "/", no self-redirect, no chains in either direction, 410 has no target.
 */
export function validateRedirect(raw: unknown, existing: Pick<Redirect, "id" | "fromPath" | "toPath">[], selfId?: string): { fromPath: string; toPath: string | null; status: 301 | 410 } {
  const d = parse(RedirectInput, raw);
  const fromPath = normPath(d.fromPath);
  if (fromPath !== fromPath.toLowerCase()) throw new HttpError(400, "fromPath must be lowercase.", "validation");
  if (fromPath === "/" || fromPath.startsWith("/admin") || fromPath.startsWith("/api")) throw new HttpError(400, "The home page, /admin and /api paths cannot be redirected.", "validation");
  const others = existing.filter((r) => r.id !== selfId);
  if (others.some((r) => r.fromPath === fromPath)) throw new HttpError(409, "A redirect from this path already exists.", "conflict");
  if (d.status === 410) {
    if (d.toPath && d.toPath.trim()) throw new HttpError(400, "A 410 (gone) rule has no target path.", "validation");
    if (others.some((r) => r.toPath === fromPath)) throw new HttpError(400, "Another redirect points to this path; marking it 410 would send visitors to a removed page.", "chain");
    return { fromPath, toPath: null, status: 410 };
  }
  const t = parse(pathRule, d.toPath ?? "");
  const toPath = normPath(t);
  if (toPath === fromPath) throw new HttpError(400, "A redirect cannot point to itself.", "self_redirect");
  if (others.some((r) => r.fromPath === toPath)) throw new HttpError(400, "No chains: the target path is itself redirected. Point directly at the final destination.", "chain");
  if (others.some((r) => r.toPath === fromPath)) throw new HttpError(400, "No chains: another redirect already points to this source path. Update that rule instead.", "chain");
  return { fromPath, toPath, status: 301 };
}

export async function createRedirect(raw: unknown, actor: Actor): Promise<Redirect> {
  const v = validateRedirect(raw, await db.redirect.findMany({ select: { id: true, fromPath: true, toPath: true } }));
  const r = await db.redirect.create({ data: { ...v, createdBy: actor.id } });
  await actor.log({ action: "redirect.create", subjectType: "Redirect", subjectId: r.id, after: v });
  return r;
}

export async function updateRedirect(id: string, raw: unknown, actor: Actor): Promise<Redirect> {
  const before = await db.redirect.findUnique({ where: { id } });
  if (!before) throw new HttpError(404, "Redirect not found.", "not_found");
  const patch = (raw ?? {}) as Record<string, unknown>;
  const status = patch.status === undefined ? before.status : Number(patch.status);
  const merged = { fromPath: patch.fromPath ?? before.fromPath, status, toPath: status === 410 ? null : patch.toPath === undefined || patch.toPath === "" ? before.toPath : patch.toPath };
  const v = validateRedirect(merged, await db.redirect.findMany({ select: { id: true, fromPath: true, toPath: true } }), id);
  const r = await db.redirect.update({ where: { id }, data: v });
  await actor.log({ action: "redirect.update", subjectType: "Redirect", subjectId: id, before: { fromPath: before.fromPath, toPath: before.toPath, status: before.status }, after: v });
  return r;
}

export async function deleteRedirect(id: string, actor: Actor): Promise<void> {
  const before = await db.redirect.findUnique({ where: { id } });
  if (!before) throw new HttpError(404, "Redirect not found.", "not_found");
  await db.redirect.delete({ where: { id } });
  await actor.log({ action: "redirect.delete", subjectType: "Redirect", subjectId: id, before: { fromPath: before.fromPath, toPath: before.toPath, status: before.status } });
}

// ——— News feed moderation ———
export async function moderateSourceItem(id: string, action: "ignore" | "draft" | "restore", actor: Actor): Promise<{ state: string; queued?: boolean }> {
  const s = await db.sourceItem.findUnique({ where: { id } });
  if (!s) throw new HttpError(404, "Feed item not found.", "not_found");
  if (action === "draft") {
    if (s.state === "DRAFTED") throw new HttpError(409, "A draft already exists for this feed item.", "bad_state");
    const job = await enqueue("news.draft", { sourceItemId: s.id }, { idempotencyKey: `draft:${s.id}`, maxAttempts: 3 });
    let queued = !!job;
    if (!job) {
      // The idempotency key already exists: re-queue the earlier job if it ended without producing a draft.
      const r = await db.job.updateMany({ where: { idempotencyKey: `draft:${s.id}`, status: { in: ["DEAD", "DONE", "DISCARDED"] } }, data: { status: "QUEUED", attempts: 0, runAt: new Date(), lastError: null, finishedAt: null, lockedAt: null, lockedBy: null } });
      queued = r.count > 0;
    }
    if (s.state === "IGNORED") await db.sourceItem.update({ where: { id }, data: { state: "NEW" } });
    await actor.log({ action: "feed.draft", subjectType: "SourceItem", subjectId: id, after: { queued } });
    return { state: s.state === "IGNORED" ? "NEW" : s.state, queued };
  }
  const state = action === "ignore" ? "IGNORED" : "NEW";
  if (action === "ignore" && s.state === "DRAFTED") throw new HttpError(409, "This item already has a draft; manage the draft instead.", "bad_state");
  await db.sourceItem.update({ where: { id }, data: { state } });
  await actor.log({ action: `feed.${action}`, subjectType: "SourceItem", subjectId: id, before: { state: s.state }, after: { state } });
  return { state };
}

// ——— Social queue ———
export const SOCIAL_STATUSES = ["DRAFT", "APPROVED", "REJECTED", "POSTED"] as const;
export const SOCIAL_LIMITS: Record<string, number> = { x: 280, telegram: 4096, discord: 2000 };

export async function editSocialDraft(id: string, bodyRaw: unknown, actor: Actor) {
  const d = await db.socialDraft.findUnique({ where: { id } });
  if (!d) throw new HttpError(404, "Social draft not found.", "not_found");
  if (d.status === "POSTED") throw new HttpError(409, "A posted draft cannot be edited.", "bad_state");
  const text = parse(z.string().trim().min(1, "text is required").max(SOCIAL_LIMITS[d.channel] ?? 2000, `too long for ${d.channel}`), bodyRaw);
  // Editing an approved draft sends it back for approval: the approved text must be the text that gets posted.
  const after = await db.socialDraft.update({ where: { id }, data: { body: text, status: d.status === "APPROVED" ? "DRAFT" : d.status, reviewedBy: d.status === "APPROVED" ? null : d.reviewedBy } });
  await actor.log({ action: "social.edit", subjectType: "SocialDraft", subjectId: id, before: { body: d.body, status: d.status }, after: { body: after.body, status: after.status } });
  return after;
}

export async function reviewSocialDraft(id: string, action: "approve" | "reject" | "reopen", actor: Actor) {
  const d = await db.socialDraft.findUnique({ where: { id } });
  if (!d) throw new HttpError(404, "Social draft not found.", "not_found");
  if (d.status === "POSTED") throw new HttpError(409, "This draft is already marked as posted.", "bad_state");
  const status = action === "approve" ? "APPROVED" : action === "reject" ? "REJECTED" : "DRAFT";
  if (d.status === status) throw new HttpError(409, `This draft is already ${status}.`, "bad_state");
  if (action === "approve" && d.body.length > (SOCIAL_LIMITS[d.channel] ?? 2000)) throw new HttpError(400, `Text exceeds the ${d.channel} limit.`, "validation");
  const after = await db.socialDraft.update({ where: { id }, data: { status, reviewedBy: action === "reopen" ? null : actor.id } });
  await actor.log({ action: `social.${action}`, subjectType: "SocialDraft", subjectId: id, before: { status: d.status }, after: { status } });
  return after;
}

// ——— Local SEO audit (tool registry + CMS content; no external data) ———
export type SeoIssue = { severity: "error" | "warn" | "info"; kind: string; where: string; href?: string; detail: string };
export const SEO_RULES = { descMin: 110, descMax: 165, thinToolWords: 250, thinContentWords: 300, minInbound: 3 } as const;

function dupes<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) { const k = key(it).trim().toLowerCase(); if (!k) continue; m.set(k, [...(m.get(k) ?? []), it]); }
  return new Map([...m].filter(([, v]) => v.length > 1));
}

export function auditTools(tools = ALL_TOOLS): { issues: SeoIssue[]; excluded: { slug: string; reason: string }[]; inbound: { slug: string; inbound: number }[] } {
  const live = tools.filter((t) => t.status === "live");
  const issues: SeoIssue[] = [];
  for (const t of live) {
    const href = `/${t.slug}`;
    if (!t.title.trim()) issues.push({ severity: "error", kind: "Missing title", where: href, href, detail: "Tool has no <title>." });
    if (!t.description.trim()) issues.push({ severity: "error", kind: "Missing description", where: href, href, detail: "Tool has no meta description." });
    else if (t.description.length < SEO_RULES.descMin || t.description.length > SEO_RULES.descMax) issues.push({ severity: "warn", kind: "Description length", where: href, href, detail: `${t.description.length} characters (target ${SEO_RULES.descMin}–${SEO_RULES.descMax}).` });
    const words = [t.summary, ...t.sections.flatMap((s) => [s.heading, ...s.body]), ...t.howTo, ...t.faq.flatMap((f) => [f.q, f.a]), ...(t.examples ?? []).map((e) => e.body)].join(" ").split(/\s+/).filter(Boolean).length;
    if (words < SEO_RULES.thinToolWords) issues.push({ severity: "warn", kind: "Thin content", where: href, href, detail: `${words} words of explanatory copy (threshold ${SEO_RULES.thinToolWords}).` });
  }
  for (const [k, v] of dupes(live, (t) => t.title)) issues.push({ severity: "error", kind: "Duplicate title", where: v.map((t) => `/${t.slug}`).join(", "), detail: `“${k}” is used by ${v.length} tools.` });
  for (const [, v] of dupes(live, (t) => t.description)) issues.push({ severity: "error", kind: "Duplicate description", where: v.map((t) => `/${t.slug}`).join(", "), detail: `Same meta description on ${v.length} tools.` });
  for (const [k, v] of dupes(live, (t) => t.h1)) issues.push({ severity: "error", kind: "Duplicate H1", where: v.map((t) => `/${t.slug}`).join(", "), detail: `“${k}” is the H1 of ${v.length} tools.` });
  const inboundMap = new Map(live.map((t) => [t.slug, 0]));
  for (const t of live) for (const r of new Set(t.related)) if (r !== t.slug && inboundMap.has(r)) inboundMap.set(r, (inboundMap.get(r) ?? 0) + 1);
  const inbound = [...inboundMap].map(([slug, n]) => ({ slug, inbound: n })).filter((x) => x.inbound < SEO_RULES.minInbound).sort((a, b) => a.inbound - b.inbound || a.slug.localeCompare(b.slug));
  return { issues, excluded: tools.filter((t) => t.status !== "live").map((t) => ({ slug: t.slug, reason: t.unavailableReason ?? "Unavailable" })), inbound };
}

export async function auditContent(): Promise<SeoIssue[]> {
  const issues: SeoIssue[] = [];
  const items: Pick<ContentItem, "type" | "slug" | "locale" | "title" | "description">[] = [];
  let after: string | undefined;
  while (items.length < 2000) {
    const batch: Pick<ContentItem, "id" | "type" | "slug" | "locale" | "title" | "description" | "body" | "noindex" | "outdatedFlag">[] = await db.contentItem.findMany({
      where: { status: "PUBLISHED", id: { gt: after } }, orderBy: { id: "asc" }, take: 50,
      select: { id: true, type: true, slug: true, locale: true, title: true, description: true, body: true, noindex: true, outdatedFlag: true },
    });
    for (const c of batch) {
      items.push({ type: c.type, slug: c.slug, locale: c.locale, title: c.title, description: c.description });
      const href = `/admin/content/${c.id}`;
      const where = `${publicPath(c)} (${c.locale})`;
      if (!c.title.trim()) issues.push({ severity: "error", kind: "Missing title", where, href, detail: "Published item has no title." });
      if (!c.description.trim()) issues.push({ severity: "error", kind: "Missing description", where, href, detail: "Published item has no meta description." });
      else if (c.description.length < SEO_RULES.descMin || c.description.length > SEO_RULES.descMax) issues.push({ severity: "warn", kind: "Description length", where, href, detail: `${c.description.length} characters (target ${SEO_RULES.descMin}–${SEO_RULES.descMax}).` });
      const w = wordCount(c.body);
      if (w < SEO_RULES.thinContentWords) issues.push({ severity: "warn", kind: "Thin content", where, href, detail: `${w} words (threshold ${SEO_RULES.thinContentWords}).` });
      if (c.noindex) issues.push({ severity: "info", kind: "Published but noindex", where, href, detail: "Search engines are told not to index this published item." });
      if (c.outdatedFlag) issues.push({ severity: "warn", kind: "Outdated", where, href, detail: c.outdatedFlag });
    }
    if (batch.length < 50) break;
    after = batch[batch.length - 1].id;
  }
  for (const [k, v] of dupes(items, (c) => `${c.locale}|${c.title}`)) issues.push({ severity: "error", kind: "Duplicate title", where: v.map((c) => publicPath(c)).join(", "), detail: `“${k.split("|")[1]}” is used by ${v.length} published items (titles double as the H1).` });
  for (const [, v] of dupes(items, (c) => `${c.locale}|${c.description}`)) if (v[0].description.trim()) issues.push({ severity: "error", kind: "Duplicate description", where: v.map((c) => publicPath(c)).join(", "), detail: `Same meta description on ${v.length} published items.` });
  return issues;
}

/** Builds the acting principal for library calls from an authenticated admin route. */
export function actorOf(auth: { user: { id: string; role: string } }, log: Actor["log"]): Actor {
  return { id: auth.user.id, role: auth.user.role, log };
}
