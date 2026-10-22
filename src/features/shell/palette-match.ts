/**
 * Narrowing the command palette (LLD-frontend 4.1; TEST-PLAN S10-02): every typed word must appear
 * in an item's label, hint or keywords, ignoring case. Items whose label starts with the text come
 * first, then those with a word starting with it; otherwise the given order is kept.
 */

export type Matchable = { label: string; hint?: string; keywords?: string };

function rank(item: Matchable, query: string): number {
  const label = item.label.toLowerCase();
  if (label.startsWith(query)) return 0;
  if (label.split(/\s+/).some((word) => word.startsWith(query))) return 1;
  return 2;
}

export function matchItems<T extends Matchable>(items: readonly T[], text: string): T[] {
  const query = text.trim().toLowerCase();
  if (!query) return [...items];
  const words = query.split(/\s+/);
  return items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      const haystack = `${item.label} ${item.hint ?? ""} ${item.keywords ?? ""}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    })
    .sort((a, b) => rank(a.item, query) - rank(b.item, query) || a.index - b.index)
    .map(({ item }) => item);
}

/** "MBW-3", "mbw-3": a task key, upper-cased; null for anything else. */
export function asTaskKey(text: string): string | null {
  const key = text.trim().toUpperCase();
  return /^[A-Z][A-Z0-9]{1,9}-[1-9]\d*$/.test(key) ? key : null;
}
