import { describe, expect, it } from "vitest";

import { moved, neighboursAt } from "./status-order";

const ids = ["a", "b", "c", "d"];

describe("S19-03 moving a status gives its new neighbours", () => {
  it("moves up, down, to the top and to the end", () => {
    expect(neighboursAt(ids, "c", 1)).toEqual({ afterId: "a", beforeId: "b" });
    expect(neighboursAt(ids, "b", 2)).toEqual({ afterId: "c", beforeId: "d" });
    expect(neighboursAt(ids, "d", 0)).toEqual({ afterId: null, beforeId: "a" });
    expect(neighboursAt(ids, "a", 3)).toEqual({ afterId: "d", beforeId: null });
  });

  it("keeps a move inside the list", () => {
    expect(neighboursAt(ids, "a", -1)).toEqual({ afterId: null, beforeId: "b" });
    expect(neighboursAt(ids, "d", 9)).toEqual({ afterId: "c", beforeId: null });
  });

  it("shows the list as it will be", () => {
    expect(moved(ids, "c", 1)).toEqual(["a", "c", "b", "d"]);
    expect(moved(ids, "a", 3)).toEqual(["b", "c", "d", "a"]);
  });
});
