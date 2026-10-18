import { describe, expect, it } from "vitest";

import { isAppError } from "../errors";

import {
  assertTextVersion,
  assertValidParent,
  completedAtAfterMove,
  diffFields,
  parseTaskKey,
  taskKey,
} from "./tasks";

const NOW = "2026-10-14T10:00:00.000Z";
const EARLIER = "2026-10-01T09:00:00.000Z";

describe("S2-04 task keys", () => {
  it("formats and parses keys", () => {
    expect(taskKey("WEB", 12)).toBe("WEB-12");
    expect(parseTaskKey("web-12")).toEqual({ projectKey: "WEB", number: 12 });
    expect(parseTaskKey("WEB-0")).toBeNull();
    expect(parseTaskKey("12-WEB")).toBeNull();
    expect(parseTaskKey("WEB12")).toBeNull();
  });
});

describe("S2-06 completedAt after a move", () => {
  it("is set when entering done", () => {
    expect(
      completedAtAfterMove({
        fromCategory: "active",
        toCategory: "done",
        completedAt: null,
        now: NOW,
      }),
    ).toBe(NOW);
  });

  it("keeps the original time when moving between done statuses", () => {
    expect(
      completedAtAfterMove({
        fromCategory: "done",
        toCategory: "done",
        completedAt: EARLIER,
        now: NOW,
      }),
    ).toBe(EARLIER);
  });

  it("is cleared when leaving done", () => {
    expect(
      completedAtAfterMove({
        fromCategory: "done",
        toCategory: "todo",
        completedAt: EARLIER,
        now: NOW,
      }),
    ).toBeNull();
  });
});

describe("S2-05 subtask rules", () => {
  const parent = { id: "p", projectId: "proj", parentId: null, deletedAt: null };

  it("accepts a top-level parent in the same project", () => {
    expect(() => assertValidParent(parent, "proj")).not.toThrow();
  });

  it.each([
    ["missing", undefined, "not_found"],
    ["deleted", { ...parent, deletedAt: NOW }, "not_found"],
    ["in another project", { ...parent, projectId: "other" }, "other_project"],
    ["itself a subtask", { ...parent, parentId: "grandparent" }, "too_deep"],
  ])("rejects a parent that is %s", (_case, candidate, reason) => {
    try {
      assertValidParent(candidate, "proj");
      expect.unreachable();
    } catch (error) {
      expect(isAppError(error, "validation_failed")).toBe(true);
      expect(isAppError(error) && error.fieldErrors[0]?.message).toBe(reason);
    }
  });
});

describe("S2-07 text versions", () => {
  it("passes only for the current version", () => {
    expect(() => assertTextVersion(3, 3)).not.toThrow();
    try {
      assertTextVersion(3, 2);
      expect.unreachable();
    } catch (error) {
      expect(isAppError(error, "version_conflict")).toBe(true);
    }
  });
});

describe("field diff", () => {
  it("lists only fields that changed", () => {
    const before = { title: "A", priority: 1, labelIds: ["x"] };
    const after = { title: "A", priority: 3, labelIds: ["x", "y"] };
    expect(diffFields(before, after, ["title", "priority", "labelIds"])).toEqual({
      priority: { from: 1, to: 3 },
      labelIds: { from: ["x"], to: ["x", "y"] },
    });
  });
});
