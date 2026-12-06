export type GuideCategory = "reporting" | "troubleshooting" | "settings" | "gameplay" | "optimization" | "account";

export const GUIDE_CATEGORY_LABEL: Record<GuideCategory, string> = {
  reporting: "Reporting & fair play",
  troubleshooting: "Troubleshooting",
  settings: "Settings & config",
  gameplay: "Gameplay",
  optimization: "Performance",
  account: "Steam account",
};

export type Guide = {
  slug: string;
  title: string;
  /** Meta description, 120–160 chars, unique. */
  description: string;
  category: GuideCategory;
  /** Answer-first summary (2–3 sentences) rendered under the H1. */
  summary: string;
  /** Markdown body (## / ### headings, lists, tables, `code`). No H1. No raw HTML. */
  body: string;
  faq?: { q: string; a: string }[];
  sources: { label: string; url: string }[];
  /** Related tool slugs (/{slug}) and guide slugs. */
  relatedTools: string[];
  relatedGuides: string[];
  published: string;
  updated: string;
};
