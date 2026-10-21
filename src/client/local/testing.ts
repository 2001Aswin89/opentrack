import { t } from "@/lib/i18n";

import { createLocalRepositories } from ".";
import type { KeyValueStorage } from "./local-store";

/** Test helpers for the in-browser data source. Used by unit tests only. */

export class MemoryStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

/** Valid, predictable UUIDv7-shaped ids. */
export function sequentialIds(): () => string {
  let n = 0;
  return () => `10000000-0000-7000-8000-${String(++n).padStart(12, "0")}`;
}

/** A clock fixed at noon local time on the given day, which tests can move forward. */
export function testClock(start = new Date(2026, 9, 14, 12)) {
  let now = start.getTime();
  return {
    now: () => new Date(now),
    advance(ms: number) {
      now += ms;
    },
  };
}

export function setupLocal(
  options: {
    storage?: MemoryStorage;
    seed?: "sample" | "large" | "none";
    clock?: ReturnType<typeof testClock>;
  } = {},
) {
  const storage = options.storage ?? new MemoryStorage();
  const clock = options.clock ?? testClock();
  const { repositories, store, reset } = createLocalRepositories({
    storage,
    writes: "immediate",
    clock: clock.now,
    newId: sequentialIds(),
    translate: t,
    seed: options.seed ?? "none",
  });
  return { ...repositories, store, storage, clock, reset };
}
