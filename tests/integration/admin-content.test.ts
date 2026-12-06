import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/session";
import { auditContent, auditTools, moderateSourceItem, createContent, createRedirect, createTranslation, deleteRedirect, editSocialDraft, lineDiff, publishIssues, reviewSocialDraft, rollbackContent, saveContent, transitionContent, validateRedirect, type Actor } from "@/lib/admin/content";

const SLUG = "t-admin-content";
const actor: Actor = { id: "t-content-actor", role: "ADMIN", log: (a) => audit({ ...a, actorId: "t-content-actor", actorRole: "ADMIN" }) };
const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const DESC = "A synthetic description that is comfortably within the allowed range for publishing content items.";
const news = (over: Record<string, unknown> = {}) => ({ type: "NEWS", title: "Synthetic test article title", slug: `${SLUG}-${Math.random().toString(36).slice(2, 8)}`, description: DESC, body: words(150), sourceUrl: "https://example.com/post", sourceName: "Example source", sourcePublishedAt: "2026-12-01", ...over });

async function code(p: Promise<unknown>): Promise<string | undefined> {
  try { await p; return "no-error"; } catch (e) { if (e instanceof HttpError) return e.code; throw e; }
}

async function clean() {
  const items = await db.contentItem.findMany({ where: { slug: { startsWith: SLUG } }, select: { id: true } });
  const ids = items.map((i) => i.id);
  await db.socialDraft.deleteMany({ where: { OR: [{ contentId: { in: ids } }, { body: { startsWith: "t-admin-social" } }] } });
  await db.job.deleteMany({ where: { idempotencyKey: { in: ids.map((i) => `social:${i}`) } } });
  await db.contentItem.deleteMany({ where: { id: { in: ids } } });
  await db.redirect.deleteMany({ where: { fromPath: { startsWith: "/t-admin-redirect" } } });
}
beforeAll(clean);
afterAll(async () => { await clean(); await db.$disconnect(); });

describe("content workflow", () => {
  it("creates a draft with version 1 and saves edits as new versions", async () => {
    const c = await createContent(news(), actor);
    expect(c).toMatchObject({ status: "DRAFT", version: 1, publishedAt: null });
    const s = await saveContent(c.id, news({ slug: c.slug, title: "Synthetic test article title, edited" }), actor);
    expect(s.version).toBe(2);
    const versions = await db.contentVersion.findMany({ where: { contentId: c.id }, orderBy: { version: "asc" } });
    expect(versions.map((v) => v.version)).toEqual([1, 2]);
    expect(versions[1].title).toBe("Synthetic test article title, edited");
  });

  it("rejects publishing NEWS without source fields", async () => {
    const c = await createContent(news({ sourceUrl: "", sourceName: "", sourcePublishedAt: "" }), actor);
    expect(await code(transitionContent(c.id, "publish", actor, { canPublish: true }))).toBe("publish_gate");
    expect(publishIssues(c).join(" ")).toMatch(/source URL/);
    expect((await db.contentItem.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("DRAFT");
  });

  it("rejects a short body and an out-of-range description", async () => {
    const c = await createContent(news({ body: words(40), description: "Too short" }), actor);
    expect(await code(transitionContent(c.id, "publish", actor, { canPublish: true }))).toBe("publish_gate");
    const issues = publishIssues(c);
    expect(issues.some((i) => i.includes("at least 120 words"))).toBe(true);
    expect(issues.some((i) => i.includes("description must be 80–170"))).toBe(true);
  });

  it("rejects an AI-generated draft until it is verified against the source, then records the reviewer", async () => {
    const c = await createContent(news(), actor);
    await db.contentItem.update({ where: { id: c.id }, data: { aiGenerated: true, status: "REVIEW", outdatedFlag: "Source edited", provenance: { model: "test", validator: { ok: true, issues: [] } } } });
    expect(await code(transitionContent(c.id, "publish", actor, { canPublish: true }))).toBe("publish_gate");
    const p = await transitionContent(c.id, "publish", actor, { canPublish: true, aiVerified: true });
    expect(p.status).toBe("PUBLISHED");
    expect(p.outdatedFlag).toBeNull();
    const prov = p.provenance as Record<string, unknown>;
    expect(prov.reviewedBy).toBe(actor.id);
    expect(typeof prov.reviewedAt).toBe("string");
    expect(prov.model).toBe("test");
  });

  it("requires the publish permission", async () => {
    const c = await createContent(news(), actor);
    expect(await code(transitionContent(c.id, "publish", actor, { canPublish: false }))).toBe("forbidden");
  });

  it("publishes: sets publishedAt once, enqueues one social.draft job, requires correction notes afterwards", async () => {
    const c = await createContent(news(), actor);
    await transitionContent(c.id, "submit", actor, { canPublish: true });
    const p = await transitionContent(c.id, "publish", actor, { canPublish: true });
    expect(p.status).toBe("PUBLISHED");
    expect(p.publishedAt).toBeInstanceOf(Date);
    expect(await db.job.count({ where: { idempotencyKey: `social:${c.id}`, type: "social.draft" } })).toBe(1);

    // Editing a published item needs a correction note, which is stored in the new version.
    expect(await code(saveContent(c.id, news({ slug: c.slug }), actor))).toBe("correction_note_required");
    const s = await saveContent(c.id, news({ slug: c.slug, body: words(160), note: "Fixed a wrong date" }), actor);
    expect(s.version).toBe(2);
    const v2 = await db.contentVersion.findFirstOrThrow({ where: { contentId: c.id, version: 2 } });
    expect(v2.note).toBe("Correction: Fixed a wrong date");

    // Re-publishing keeps the original publication date and does not enqueue a second social job.
    await transitionContent(c.id, "unpublish", actor, { canPublish: true });
    const again = await transitionContent(c.id, "publish", actor, { canPublish: true });
    expect(again.publishedAt?.getTime()).toBe(p.publishedAt?.getTime());
    expect(await db.job.count({ where: { idempotencyKey: `social:${c.id}` } })).toBe(1);
    expect(await code(transitionContent(c.id, "submit", actor, { canPublish: true }))).toBe("bad_state");

    const logs = await db.auditLog.findMany({ where: { subjectType: "ContentItem", subjectId: c.id }, select: { action: true } });
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(["content.create", "content.submit", "content.publish", "content.correct", "content.unpublish"]));
  });

  it("rollback creates a new version that copies the old one", async () => {
    const c = await createContent(news({ title: "Original synthetic title", body: words(130) }), actor);
    await saveContent(c.id, news({ slug: c.slug, title: "Changed synthetic title", body: words(140) }), actor);
    const r = await rollbackContent(c.id, 1, actor);
    expect(r.version).toBe(3);
    expect(r.title).toBe("Original synthetic title");
    const versions = await db.contentVersion.findMany({ where: { contentId: c.id }, orderBy: { version: "asc" } });
    expect(versions).toHaveLength(3);
    expect(versions[2]).toMatchObject({ version: 3, title: "Original synthetic title", body: words(130) });
    expect(versions[2].note).toMatch(/Rollback to v1/);
    expect(versions[1].title).toBe("Changed synthetic title"); // history is never rewritten
    expect(await code(rollbackContent(c.id, 3, actor))).toBe("bad_state");
    expect(await code(rollbackContent(c.id, 99, actor))).toBe("not_found");
  });

  it("creates a translation draft with the same slug and rejects duplicates", async () => {
    const c = await createContent(news(), actor);
    const t = await createTranslation(c.id, "de", actor);
    expect(t).toMatchObject({ slug: c.slug, type: "NEWS", locale: "de", status: "DRAFT" });
    expect(await code(createTranslation(c.id, "de", actor))).toBe("conflict");
    expect(await code(createTranslation(c.id, "en", actor))).toBe("validation");
    expect(await code(createTranslation(c.id, "xx", actor))).toBe("validation");
  });

  it("diffs line by line", () => {
    expect(lineDiff("a\nb\nc", "a\nx\nc")).toEqual([{ op: "same", text: "a" }, { op: "del", text: "b" }, { op: "add", text: "x" }, { op: "same", text: "c" }]);
  });
});

describe("redirect validation", () => {
  const existing = [{ id: "1", fromPath: "/old", toPath: "/new" }];
  const err = (raw: unknown, ex = existing) => { try { validateRedirect(raw, ex); return "no-error"; } catch (e) { return (e as HttpError).code; } };

  it("accepts a valid 301 and a 410 without target", () => {
    expect(validateRedirect({ fromPath: "/a/", toPath: "/b", status: 301 }, existing)).toEqual({ fromPath: "/a", toPath: "/b", status: 301 });
    expect(validateRedirect({ fromPath: "/gone", toPath: "", status: 410 }, existing)).toEqual({ fromPath: "/gone", toPath: null, status: 410 });
  });
  it("rejects self-redirects", () => { expect(err({ fromPath: "/a", toPath: "/a", status: 301 })).toBe("self_redirect"); });
  it("rejects chains in both directions", () => {
    expect(err({ fromPath: "/a", toPath: "/old", status: 301 })).toBe("chain"); // target is itself redirected
    expect(err({ fromPath: "/new", toPath: "/c", status: 301 })).toBe("chain"); // an existing rule points here
  });
  it("rejects uppercase, missing leading slash, external targets and other statuses", () => {
    expect(err({ fromPath: "/Upper", toPath: "/b", status: 301 })).toBe("validation");
    expect(err({ fromPath: "no-slash", toPath: "/b", status: 301 })).toBe("validation");
    expect(err({ fromPath: "/a", toPath: "https://evil.example/", status: 301 })).toBe("validation");
    expect(err({ fromPath: "/a", toPath: "/b", status: 302 })).toBe("validation");
    expect(err({ fromPath: "/a", toPath: "/b", status: 410 })).toBe("validation");
    expect(err({ fromPath: "/old", toPath: "/b", status: 301 })).toBe("conflict");
    expect(err({ fromPath: "/admin/x", toPath: "/b", status: 301 })).toBe("validation");
  });
  it("persists, audits and enforces the rules against stored rows", async () => {
    const r = await createRedirect({ fromPath: "/t-admin-redirect-a", toPath: "/t-admin-redirect-b", status: 301 }, actor);
    expect(await code(createRedirect({ fromPath: "/t-admin-redirect-c", toPath: "/t-admin-redirect-a", status: 301 }, actor))).toBe("chain");
    expect(await db.auditLog.count({ where: { action: "redirect.create", subjectId: r.id } })).toBe(1);
    await deleteRedirect(r.id, actor);
    expect(await db.redirect.findUnique({ where: { id: r.id } })).toBeNull();
  });
});

describe("social queue", () => {
  it("approves, sends edited approved drafts back to DRAFT, and enforces channel limits", async () => {
    const d = await db.socialDraft.create({ data: { channel: "x", body: "t-admin-social hello" } });
    expect((await reviewSocialDraft(d.id, "approve", actor)).status).toBe("APPROVED");
    const e = await editSocialDraft(d.id, "t-admin-social edited", actor);
    expect(e).toMatchObject({ status: "DRAFT", body: "t-admin-social edited", reviewedBy: null });
    expect(await code(editSocialDraft(d.id, "t-admin-social " + "x".repeat(300), actor))).toBe("validation");
    expect((await reviewSocialDraft(d.id, "reject", actor)).status).toBe("REJECTED");
  });
});

describe("local SEO audit and feed moderation", () => {
  it("flags duplicate titles, short descriptions, thin tools, excluded tools and weak internal linking", async () => {
    const base = { title: "A unique title", description: "d".repeat(130), h1: "H1 a", summary: "word ".repeat(300), sections: [], howTo: [], faq: [], related: ["b", "c"], status: "live" };
    const tools = [
      { ...base, slug: "a" },
      { ...base, slug: "b", h1: "H1 b", description: "too short", related: ["a"] },
      { ...base, slug: "c", h1: "H1 c", title: "Another title", description: "e".repeat(130), summary: "thin", related: ["a"] },
      { ...base, slug: "d", status: "unavailable", unavailableReason: "No data source" },
    ] as never;
    const r = auditTools(tools);
    const kinds = r.issues.map((i) => i.kind);
    expect(kinds).toEqual(expect.arrayContaining(["Duplicate title", "Description length", "Thin content"]));
    expect(r.excluded).toEqual([{ slug: "d", reason: "No data source" }]);
    expect(r.inbound.map((x) => x.slug).sort()).toEqual(["a", "b", "c"]);
    expect(Array.isArray(await auditContent())).toBe(true);
  });
  it("ignores, restores and queues a draft job once per feed item", async () => {
    const s = await db.sourceItem.create({ data: { feed: "t-admin-feed", externalId: `x-${Date.now()}`, url: "https://example.com/p", title: "Synthetic post", hash: "h", raw: "raw" } });
    try {
      expect((await moderateSourceItem(s.id, "ignore", actor)).state).toBe("IGNORED");
      expect((await moderateSourceItem(s.id, "restore", actor)).state).toBe("NEW");
      expect((await moderateSourceItem(s.id, "draft", actor)).queued).toBe(true);
      expect((await moderateSourceItem(s.id, "draft", actor)).queued).toBe(false); // already queued
      expect(await db.job.count({ where: { idempotencyKey: `draft:${s.id}` } })).toBe(1);
    } finally {
      await db.job.deleteMany({ where: { idempotencyKey: `draft:${s.id}` } });
      await db.sourceItem.delete({ where: { id: s.id } });
    }
  });
});
