/**
 * Personal Command Center: which widgets a signed-in user sees, in what order, and which quick-launch
 * shortcuts they pinned. Only ids from the fixed lists below are stored; everything else is dropped.
 */
import { z } from "zod";
import { db } from "@/lib/db";

export const WIDGETS = [
  { id: "profile", title: "Steam profile", source: "verified" },
  { id: "launch", title: "Quick launch", source: "links" },
  { id: "daily", title: "Today's training", source: "computed" },
  { id: "training", title: "Training progress", source: "computed" },
  { id: "matches", title: "Match statistics", source: "manual" },
  { id: "ratings", title: "Premier rating & FACEIT Elo", source: "manual" },
  { id: "inventory", title: "Inventory value", source: "estimate" },
  { id: "configs", title: "Saved configurations", source: "yours" },
  { id: "favorites", title: "Favorite tools & maps", source: "yours" },
  { id: "recent", title: "Recently used tools", source: "browser" },
  { id: "esports", title: "Esports calendar", source: "provider" },
  { id: "achievements", title: "Achievements", source: "computed" },
  { id: "notifications", title: "Notifications", source: "yours" },
  { id: "wishlist", title: "Skin wishlist", source: "yours" },
] as const;
export type WidgetId = (typeof WIDGETS)[number]["id"];
export const WIDGET_IDS = WIDGETS.map((w) => w.id) as WidgetId[];

export const SOURCE_LABEL: Record<(typeof WIDGETS)[number]["source"], string> = {
  verified: "From Steam",
  links: "Links",
  computed: "From your saved results",
  manual: "Entered by you",
  estimate: "Estimate",
  yours: "Your account",
  browser: "This browser only",
  provider: "PandaScore data",
};

/** Standard, authorised launch and site links only. */
export const SHORTCUTS = [
  { id: "launch-cs2", label: "Launch CS2", href: "steam://rungameid/730", external: true },
  { id: "steam-friends", label: "Steam friends", href: "steam://open/friends", external: true },
  { id: "steam-store", label: "CS2 on Steam", href: "https://store.steampowered.com/app/730/", external: true },
  { id: "steam-support", label: "Steam Support", href: "https://help.steampowered.com/", external: true },
  { id: "faceit", label: "FACEIT", href: "https://www.faceit.com/en/cs2", external: true },
  { id: "servers", label: "Community servers", href: "/cs2-community-server-browser", external: false },
  { id: "match-prep", label: "Before match", href: "/match-prep", external: false },
  { id: "training", label: "Daily training", href: "/training", external: false },
  { id: "vault", label: "Config vault", href: "/vault", external: false },
  { id: "match-review", label: "Match review", href: "/match-review", external: false },
  { id: "esports", label: "Esports calendar", href: "/esports", external: false },
  { id: "briefing", label: "Daily briefing", href: "/briefing", external: false },
  { id: "report", label: "Prepare a report", href: "/report-now", external: false },
  { id: "skins", label: "My skins", href: "/skins/portfolio", external: false },
] as const;
export type ShortcutId = (typeof SHORTCUTS)[number]["id"];
export const DEFAULT_SHORTCUTS: ShortcutId[] = ["launch-cs2", "briefing", "match-prep", "training", "vault", "match-review", "esports"];

export type Layout = { order: WidgetId[]; hidden: WidgetId[]; shortcuts: ShortcutId[]; premierRating: number | null; faceitElo: number | null };

const isWidget = (x: string): x is WidgetId => (WIDGET_IDS as string[]).includes(x);
const isShortcut = (x: string): x is ShortcutId => SHORTCUTS.some((s) => s.id === x);

/** Keeps saved order, appends widgets added since, drops unknown ids. */
export function normalise(row: { order: string[]; hidden: string[]; shortcuts: string[]; premierRating: number | null; faceitElo: number | null } | null): Layout {
  const order = [...new Set((row?.order ?? []).filter(isWidget))];
  for (const id of WIDGET_IDS) if (!order.includes(id)) order.push(id);
  return {
    order,
    hidden: [...new Set((row?.hidden ?? []).filter(isWidget))],
    shortcuts: row ? [...new Set(row.shortcuts.filter(isShortcut))] : DEFAULT_SHORTCUTS,
    premierRating: row?.premierRating ?? null,
    faceitElo: row?.faceitElo ?? null,
  };
}

export const LAYOUT_SCHEMA = z.object({
  order: z.array(z.string()).max(40),
  hidden: z.array(z.string()).max(40),
  shortcuts: z.array(z.string()).max(40),
  // Premier ratings run to the tens of thousands; FACEIT Elo to a few thousand.
  premierRating: z.number().int().min(0).max(60000).nullable(),
  faceitElo: z.number().int().min(100).max(6000).nullable(),
}).strict();

export async function getLayout(userId: string): Promise<Layout> {
  return normalise(await db.dashboardLayout.findUnique({ where: { userId } }));
}

export async function saveLayout(userId: string, input: z.infer<typeof LAYOUT_SCHEMA>): Promise<Layout> {
  const n = normalise({ ...input, order: input.order, hidden: input.hidden, shortcuts: input.shortcuts });
  const data = { order: n.order, hidden: n.hidden, shortcuts: n.shortcuts, premierRating: n.premierRating, faceitElo: n.faceitElo };
  await db.dashboardLayout.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return n;
}
