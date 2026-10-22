import { describe, expect, it } from "vitest";

import { formatHiddenColumns, parseHiddenColumns } from "./list-columns";

describe("S11-05 hidden list columns", () => {
  it("reads the stored list, ignoring unknown names", () => {
    expect([...parseHiddenColumns("updated,key,colour,")]).toEqual(["updated", "key"]);
    expect(parseHiddenColumns("").size).toBe(0);
  });

  it("stores them in column order, so the same choice is stored the same way", () => {
    expect(formatHiddenColumns(new Set(["updated", "key"]))).toBe("key,updated");
    expect(formatHiddenColumns(new Set())).toBe("");
  });
});
