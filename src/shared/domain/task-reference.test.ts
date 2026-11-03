import { describe, expect, it } from "vitest";

import { parseTaskReference } from "./task-reference";

/** Searches that name a task (docs/TEST-PLAN.md S48-01). */
describe("S48-01 a task named by its key or number", () => {
  it("reads a key with its number, in any case, or a number alone", () => {
    expect(parseTaskReference("WEB-12")).toEqual({ key: "WEB", number: 12 });
    expect(parseTaskReference(" web-12 ")).toEqual({ key: "WEB", number: 12 });
    expect(parseTaskReference("12")).toEqual({ key: null, number: 12 });
  });

  it("is not fooled by words, dates or keys of the wrong shape", () => {
    for (const text of ["WEB", "WEB-", "-12", "2026-11-04", "W-1", "WEB-0", "0", "12a", "web 12"]) {
      expect(parseTaskReference(text), text).toBeNull();
    }
  });
});
