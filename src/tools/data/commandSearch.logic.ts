/**
 * Pure helpers for the command search UI. Kept free of React and of the full dataset so the browser bundle
 * only carries the slim index in `command-index.generated.ts`.
 */
import { searchCommands, type CommandSearchItem } from "@/content/commands/search";
import type { CommandCategory } from "@/content/commands/types";

export type CategoryOption = { id: CommandCategory; label: string };

export type CommandGroup<T> = { category: CategoryOption; items: T[] };

/** Group already-filtered results by category, in the given category order, dropping empty groups. */
export function groupByCategory<T extends CommandSearchItem>(items: readonly T[], categories: readonly CategoryOption[]): CommandGroup<T>[] {
  return categories
    .map((category) => ({ category, items: items.filter((i) => i.category === category.id) }))
    .filter((g) => g.items.length > 0);
}

/** Search + optional grouping in one call; grouping only applies while the query is empty. */
export function buildView<T extends CommandSearchItem>(items: readonly T[], categories: readonly CategoryOption[], query: string, category: CommandCategory | "all", grouped: boolean): { results: T[]; groups: CommandGroup<T>[] | null } {
  const results = searchCommands(items, query, category);
  const showGroups = grouped && query.trim() === "";
  return { results, groups: showGroups ? groupByCategory(results, categories) : null };
}

/** "1 command" / "12 commands". */
export function countLabel(shown: number, total: number): string {
  const noun = total === 1 ? "command" : "commands";
  return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
}
