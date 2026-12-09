/** One searchable entry. Kept small: the whole index is sent to the browser. */
export type SearchDoc = {
  /** Globally unique, `${type}:${key}`. */
  id: string;
  /** Group key, e.g. "tool", "map", "callout", "guide", "command", "news". */
  type: string;
  title: string;
  /** Site-relative URL. */
  url: string;
  /** Short description (at most 100 chars). */
  desc?: string;
  /** Extra match terms, space-separated, already normalised. Not displayed. */
  kw?: string;
  /** Optional stable reference other UI can key on (e.g. the tool slug, for a per-tool icon). */
  ref?: string;
};

export type SearchGroup = { type: string; label: string };

export type SearchIndex = {
  v: 1;
  generatedAt: string;
  groups: SearchGroup[];
  /** Doc ids shown as suggestions while the query is empty. */
  suggested: string[];
  docs: SearchDoc[];
};

/**
 * A pluggable index source. Add one to `SEARCH_SOURCES` in ./sources.ts (or call `registerSearchSource`) to make a new
 * section searchable. `load` must only return real, public, indexable content.
 */
export type SearchSource = {
  type: string;
  label: string;
  load: () => SearchDoc[] | Promise<SearchDoc[]>;
};
