export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "") || "update";
}

export type DraftCheck = { ok: boolean; issues: string[] };

/**
 * Strict source-backed gate for AI drafts: every number in the draft must appear in the source,
 * the draft must not be a near-copy, and it must meet structure/length requirements.
 */
export function validateDraft(d: { title?: string; description?: string; body?: string }, source: string): DraftCheck {
  const issues: string[] = [];
  if (!d.title || d.title.length < 15 || d.title.length > 110) issues.push("title length");
  if (!d.description || d.description.length < 80 || d.description.length > 170) issues.push("description length");
  const body = d.body ?? "";
  const words = body.split(/\s+/).filter(Boolean).length;
  if (words < 120) issues.push("body too short");
  if (!/##\s+What changed/i.test(body)) issues.push("missing 'What changed' section");

  const norm = (s: string) => s.replace(/,/g, "");
  const srcNums = new Set((norm(source).match(/\d+(?:\.\d+)?/g) ?? []));
  const draftNums = norm(`${d.title ?? ""} ${d.description ?? ""} ${body}`).match(/\d+(?:\.\d+)?/g) ?? [];
  const unknown = [...new Set(draftNums.filter((n) => !srcNums.has(n) && n !== "2"))]; // "2" appears in "CS2"/"Counter-Strike 2"
  if (unknown.length) issues.push(`numbers not found in source: ${unknown.slice(0, 8).join(", ")}`);

  // Originality: no long verbatim runs copied from the source.
  const srcLower = source.toLowerCase();
  const sentences = body.split(/(?<=[.!?])\s+/).map((s) => s.replace(/[#*_`>-]/g, "").trim().toLowerCase()).filter((s) => s.split(" ").length >= 12);
  const copied = sentences.filter((s) => srcLower.includes(s)).length;
  if (copied > 1) issues.push(`${copied} sentences copied verbatim from the source`);
  return { ok: issues.length === 0, issues };
}
