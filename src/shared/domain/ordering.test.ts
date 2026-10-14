import { describe, expect, it } from "vitest";

import {
  compareByPosition,
  compareKeys,
  freshKeys,
  isStrictlyOrdered,
  keyAfter,
  keyBetween,
} from "./ordering";

describe("ordering keys", () => {
  it("compares by character code, like Postgres COLLATE C", () => {
    expect(compareKeys("Zz", "a0")).toBe(-1); // "Z" (90) sorts before "a" (97)
    expect("Zz".localeCompare("a0")).toBe(1); // localeCompare would get this wrong
  });

  it("generates a key strictly between two neighbours", () => {
    const [a, b] = freshKeys(2) as [string, string];
    const middle = keyBetween(a, b);
    expect(middle).not.toBeNull();
    expect(compareKeys(a, middle!)).toBe(-1);
    expect(compareKeys(middle!, b)).toBe(-1);
  });

  it("supports open ends for the top and bottom of a column", () => {
    const only = keyBetween(null, null)!;
    expect(compareKeys(keyBetween(null, only)!, only)).toBe(-1);
    expect(compareKeys(only, keyAfter(only))).toBe(-1);
  });

  it("refuses neighbours that are equal or reversed", () => {
    expect(isStrictlyOrdered("a1", "a1")).toBe(false);
    expect(keyBetween("a1", "a1")).toBeNull();
    expect(keyBetween("a2", "a1")).toBeNull();
  });

  it("keeps a stable total order through many inserts", () => {
    const keys: string[] = [keyBetween(null, null)!];
    for (let i = 0; i < 200; i++) {
      const index = (i * 7) % (keys.length + 1);
      const key = keyBetween(keys[index - 1] ?? null, keys[index] ?? null)!;
      keys.splice(index, 0, key);
    }
    const sorted = [...keys].sort(compareKeys);
    expect(sorted).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("breaks ties between equal keys by id", () => {
    const items = [
      { id: "b", position: "a0" },
      { id: "a", position: "a0" },
    ];
    expect(items.sort(compareByPosition).map((i) => i.id)).toEqual(["a", "b"]);
  });
});
