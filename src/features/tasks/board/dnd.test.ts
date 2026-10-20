import { describe, expect, it } from "vitest";

import { dueState } from "../due-state";

import { boardAnnouncements } from "./announcements";
import { applyMoves, createMoveQueue, dropIndex, placementOf, type ColumnIds } from "./dnd";

const columns: ColumnIds = {
  todo: ["a", "b", "c"],
  doing: ["d"],
  done: [],
};

describe("S6-07 placement of a dropped card", () => {
  it("between two cards in another column", () => {
    expect(placementOf(columns, "b", "doing", 1)).toEqual({
      statusId: "doing",
      afterId: "d",
      beforeId: null,
      noop: false,
    });
    expect(placementOf(columns, "d", "todo", 1)).toEqual({
      statusId: "todo",
      afterId: "a",
      beforeId: "b",
      noop: false,
    });
  });

  it("within its own column, counting the column without the card", () => {
    expect(placementOf(columns, "a", "todo", 2)).toEqual({
      statusId: "todo",
      afterId: "c",
      beforeId: null,
      noop: false,
    });
  });

  it("S6-19 into an empty column, and back where it was (no request)", () => {
    expect(placementOf(columns, "a", "done", 0)).toMatchObject({
      afterId: null,
      beforeId: null,
      noop: false,
    });
    expect(placementOf(columns, "b", "todo", 1).noop).toBe(true);
  });
});

describe("S6-07 the index of a drop within a column", () => {
  it("takes the place of the card it is over, or stays where the preview put it", () => {
    expect(dropIndex(["a", "b", "c"], "c", "a")).toBe(0);
    expect(dropIndex(["a", "b", "c"], "a", "c")).toBe(2);
    expect(dropIndex(["a", "b", "c"], "b", "todo")).toBe(1);
  });
});

describe("S6-08 optimistic display of moves still saving", () => {
  const cards = {
    todo: [
      { id: "a", statusId: "todo" },
      { id: "b", statusId: "todo" },
    ],
    doing: [{ id: "d", statusId: "doing" }],
  };

  it("shows a moved card in its new place and adjusts the counts", () => {
    const shown = applyMoves(cards, { todo: 2, doing: 1 }, [
      { taskId: "a", toStatusId: "doing", index: 1 },
    ]);
    expect(shown.columns.todo?.map((c) => c.id)).toEqual(["b"]);
    expect(shown.columns.doing).toEqual([
      { id: "d", statusId: "doing" },
      { id: "a", statusId: "doing" },
    ]);
    expect(shown.counts).toEqual({ todo: 1, doing: 2 });
  });

  it("rolls back by simply dropping the move, and ignores cards that are not loaded", () => {
    expect(applyMoves(cards, { todo: 2, doing: 1 }, []).columns).toEqual(cards);
    expect(
      applyMoves(cards, { todo: 2, doing: 1 }, [{ taskId: "x", toStatusId: "doing", index: 0 }])
        .counts,
    ).toEqual({ todo: 2, doing: 1 });
  });
});

describe("S6-09 moves of the same card run in order", () => {
  it("waits for the previous move of that card, even if it failed", async () => {
    const queue = createMoveQueue();
    const order: string[] = [];
    let releaseFirst: () => void = () => undefined;
    const first = queue.run("a", async () => {
      await new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      order.push("a1");
      throw new Error("offline");
    });
    const second = queue.run("a", async () => {
      order.push("a2");
    });
    const other = queue.run("b", async () => {
      order.push("b1");
    });
    await other;
    expect(order).toEqual(["b1"]);
    releaseFirst();
    await expect(first).rejects.toThrow("offline");
    await second;
    expect(order).toEqual(["b1", "a1", "a2"]);
  });
});

describe("S6-12 due chips", () => {
  const today = "2026-10-20";
  it("are red when overdue, amber within two days, plain later or when done", () => {
    expect(dueState("2026-10-19", today, false)).toBe("overdue");
    expect(dueState("2026-10-20", today, false)).toBe("soon");
    expect(dueState("2026-10-22", today, false)).toBe("soon");
    expect(dueState("2026-10-23", today, false)).toBe("later");
    expect(dueState("2026-10-19", today, true)).toBe("later");
  });
});

describe("S6-24 move announcements", () => {
  const snapshot = () => ({
    columns: { todo: ["a", "b"], doing: ["d", "a2"] },
    keyOf: (id: string) => `WEB-${id}`,
    statusName: (id: string) => (id === "todo" ? "To do" : "In progress"),
  });
  const announce = boardAnnouncements(snapshot);

  it("names the card, the column and the position", () => {
    expect(announce.onDragStart({ active: { id: "b" } })).toBe(
      "Picked up WEB-b in To do, position 2 of 2.",
    );
    expect(announce.onDragOver({ active: { id: "b" }, over: { id: "b" } })).toBeUndefined();
    expect(announce.onDragOver({ active: { id: "a2" }, over: { id: "doing" } })).toBe(
      "WEB-a2 is over In progress, position 2 of 2.",
    );
    expect(announce.onDragEnd({ active: { id: "d" }, over: { id: "doing" } })).toBe(
      "Moved WEB-d to In progress, position 1 of 2.",
    );
    expect(announce.onDragEnd({ active: { id: "d" }, over: { id: "a2" } })).toBe(
      "Moved WEB-d to In progress, position 2 of 2.",
    );
    expect(announce.onDragCancel({ active: { id: "a" } })).toBe(
      "Move cancelled. WEB-a is back where it was.",
    );
  });
});
