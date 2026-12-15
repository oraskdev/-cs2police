/** Next and previous entries in a stable, topic-specific list. No links to self or duplicates. */
export function neighbours<T>(entries: T[], isCurrent: (entry: T) => boolean, limit = 2): T[] {
  const pos = entries.findIndex(isCurrent);
  if (pos < 0) return [];
  const rest = [...entries.slice(pos + 1), ...entries.slice(0, pos)];
  const out: T[] = [];
  while (rest.length && out.length < limit) out.push((out.length % 2 ? rest.pop() : rest.shift())!);
  return out;
}
