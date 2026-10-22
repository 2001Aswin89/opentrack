import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";

/**
 * Ordering keys for statuses and tasks (HLD section 6, LLD-backend 4.4). Keys are strings compared
 * by character code, exactly like Postgres `COLLATE "C"`; never compare them with localeCompare.
 */

export type OrderKey = string;

/** Byte-wise comparison matching the database collation. */
export function compareKeys(a: OrderKey, b: OrderKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sorts by key, then by id, so equal keys (possible only briefly) stay deterministic. */
export function compareByPosition<T extends { position: OrderKey; id: string }>(
  a: T,
  b: T,
): number {
  return compareKeys(a.position, b.position) || compareKeys(a.id, b.id);
}

/** True when a key can be generated between the two neighbours. */
export function isStrictlyOrdered(after: OrderKey | null, before: OrderKey | null): boolean {
  return after === null || before === null || compareKeys(after, before) < 0;
}

/**
 * A key between two neighbours (null = open end). Returns null when the neighbours are not strictly
 * ordered; callers then renormalise the column (server) or skip the optimistic key (client).
 */
export function keyBetween(after: OrderKey | null, before: OrderKey | null): OrderKey | null {
  if (!isStrictlyOrdered(after, before)) return null;
  return generateKeyBetween(after, before);
}

/** A key after the last one, for appending to a column. */
export function keyAfter(last: OrderKey | null): OrderKey {
  return generateKeyBetween(last, null);
}

/** Keys after the last one, in order, for appending several items to a column at once. */
export function keysAfter(last: OrderKey | null, count: number): OrderKey[] {
  return generateNKeysBetween(last, null, count);
}

/** Evenly spaced fresh keys, for creating or renormalising a whole column. */
export function freshKeys(count: number): OrderKey[] {
  return generateNKeysBetween(null, null, count);
}

type Positioned = { id: string; position: OrderKey };

/**
 * Where an item lands among its siblings (sorted by position, the item itself left out): after
 * `afterId`, else before `beforeId`, else at the end. A neighbour that is no longer among the
 * siblings is ignored. When the neighbours share a key, the siblings get fresh keys first and
 * `renumbered` lists the ones that changed. Used for task moves and status reordering.
 */
export function placeAmong(
  siblings: readonly Positioned[],
  neighbours: { afterId?: string | null; beforeId?: string | null },
): { position: OrderKey; renumbered: Map<string, OrderKey> } {
  const indexOf = (id: string | null | undefined) =>
    id ? siblings.findIndex((s) => s.id === id) : -1;
  const afterIndex = indexOf(neighbours.afterId);
  const beforeIndex = indexOf(neighbours.beforeId);
  const slot = afterIndex >= 0 ? afterIndex + 1 : beforeIndex >= 0 ? beforeIndex : siblings.length;

  const renumbered = new Map<string, OrderKey>();
  let keys = siblings.map((s) => s.position);
  let position = keyBetween(keys[slot - 1] ?? null, keys[slot] ?? null);
  if (position === null) {
    keys = freshKeys(siblings.length);
    siblings.forEach((sibling, i) => {
      const key = keys[i];
      if (key !== undefined && key !== sibling.position) renumbered.set(sibling.id, key);
    });
    // Fresh keys are strictly ordered, so a key between them always exists.
    position = generateKeyBetween(keys[slot - 1] ?? null, keys[slot] ?? null);
  }
  return { position, renumbered };
}
