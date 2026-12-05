import { describe, expect, it } from "vitest";

import { runEach } from "./run-each";

describe("S56-04 running a bulk action on each task", () => {
  it("runs them one after another, in order", async () => {
    const order: string[] = [];
    const result = await runEach(["a", "b", "c"], async (item) => {
      order.push(`start ${item}`);
      await Promise.resolve();
      order.push(`end ${item}`);
    });
    expect(order).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"]);
    expect(result).toEqual({ done: ["a", "b", "c"], failed: 0, error: undefined });
  });

  it("keeps going after a failure and counts it, with the first error", async () => {
    const first = new Error("first");
    const result = await runEach([1, 2, 3, 4], async (item) => {
      if (item === 2) throw first;
      if (item === 4) throw new Error("second");
    });
    expect(result.done).toEqual([1, 3]);
    expect(result.failed).toBe(2);
    expect(result.error).toBe(first);
  });
});
