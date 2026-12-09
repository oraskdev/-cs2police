/**
 * Merge a translation over its English source. Every string leaf of the source is a translatable unit; a leaf the
 * translation lacks keeps the English text and is reported as missing. Keys the source does not have are ignored
 * (and reported as stale by scripts/i18n-check.ts). Pure and client-safe.
 */
export type Coverage = { total: number; translated: number; missing: string[] };

export function overlay<T>(en: T, tr: unknown, at = ""): { value: T; coverage: Coverage } {
  if (typeof en === "string") {
    const ok = typeof tr === "string" && tr.trim() !== "";
    return { value: (ok ? tr : en) as T, coverage: { total: 1, translated: ok ? 1 : 0, missing: ok ? [] : [at || "(root)"] } };
  }
  const cov: Coverage = { total: 0, translated: 0, missing: [] };
  const add = (c: Coverage) => { cov.total += c.total; cov.translated += c.translated; cov.missing.push(...c.missing); };
  if (Array.isArray(en)) {
    const arr = Array.isArray(tr) ? tr : [];
    const value = en.map((item, i) => { const r = overlay(item, arr[i], `${at}[${i}]`); add(r.coverage); return r.value; });
    return { value: value as T, coverage: cov };
  }
  if (en && typeof en === "object") {
    const obj = tr && typeof tr === "object" && !Array.isArray(tr) ? (tr as Record<string, unknown>) : {};
    const value: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(en as Record<string, unknown>)) {
      const r = overlay(v, obj[k], at ? `${at}.${k}` : k);
      value[k] = r.value;
      add(r.coverage);
    }
    return { value: value as T, coverage: cov };
  }
  return { value: en, coverage: cov };
}

/** Keys present in a translation but not in the English source (renamed or removed source text). */
export function staleKeys(en: unknown, tr: unknown, at = ""): string[] {
  if (tr === undefined || tr === null || typeof en === "string") return [];
  if (Array.isArray(en)) return Array.isArray(tr) ? tr.flatMap((x, i) => (i >= en.length ? [`${at}[${i}]`] : staleKeys(en[i], x, `${at}[${i}]`))) : [at];
  if (en && typeof en === "object" && typeof tr === "object" && !Array.isArray(tr)) {
    const e = en as Record<string, unknown>;
    return Object.entries(tr as Record<string, unknown>).flatMap(([k, v]) => (k in e ? staleKeys(e[k], v, at ? `${at}.${k}` : k) : [at ? `${at}.${k}` : k]));
  }
  return [];
}

export function percent(c: Coverage): number {
  return c.total ? Math.floor((c.translated / c.total) * 100) : 0;
}
