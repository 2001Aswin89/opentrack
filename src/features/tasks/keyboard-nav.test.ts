import { describe, expect, it } from "vitest";

import { moveTaskFocus } from "./keyboard-nav";

describe("moving between tasks", () => {
  const list = [["A", "B", "C"]];

  it("S9-04 Down and Up step through the list and stop at either end", () => {
    expect(moveTaskFocus(list, "A", "next")).toBe("B");
    expect(moveTaskFocus(list, "B", "previous")).toBe("A");
    expect(moveTaskFocus(list, "C", "next")).toBeNull();
    expect(moveTaskFocus(list, "A", "previous")).toBeNull();
  });

  it("S9-06 with no task focused, any move starts at the first task", () => {
    expect(moveTaskFocus(list, null, "next")).toBe("A");
    expect(moveTaskFocus(list, null, "previous")).toBe("A");
    expect(moveTaskFocus([[], ["X"]], null, "next")).toBe("X");
    expect(moveTaskFocus([[], []], null, "next")).toBeNull();
  });

  it("S9-05 Left and Right go to the same row of the nearest column with cards", () => {
    const board = [["A1", "A2", "A3"], [], ["C1"], ["D1", "D2"]];
    expect(moveTaskFocus(board, "A2", "right")).toBe("C1");
    expect(moveTaskFocus(board, "C1", "right")).toBe("D1");
    expect(moveTaskFocus(board, "D2", "left")).toBe("C1");
    expect(moveTaskFocus(board, "C1", "left")).toBe("A1");
    expect(moveTaskFocus(board, "A3", "left")).toBeNull();
    expect(moveTaskFocus(board, "D1", "right")).toBeNull();
    expect(moveTaskFocus(board, "A3", "next")).toBeNull();
  });

  it("S9-04 a task that is no longer showing restarts at the first task", () => {
    expect(moveTaskFocus(list, "Z", "next")).toBe("A");
  });
});
