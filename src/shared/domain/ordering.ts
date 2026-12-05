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

/** Evenly spaced fresh keys, for creating or renormalising a whole column. */
export function freshKeys(count: number): OrderKey[] {
  return generateNKeysBetween(null, null, count);
}
