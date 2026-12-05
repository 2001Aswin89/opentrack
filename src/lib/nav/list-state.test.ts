import { describe, expect, it } from "vitest";

import { listStateToSearch, parseListState } from "./list-state";
import { toSearchParams } from "./routes";

const parse = (query: string) => parseListState(new URLSearchParams(query));

describe("S4-03 S4-27 list state in the URL", () => {
  it("reads sort, direction, collapsed groups and the open task", () => {
    expect(parse("sort=due&dir=desc&collapsed=a,b&task=mbw-12")).toEqual({
      sort: "due",
      dir: "desc",
      collapsed: ["a", "b"],
      task: "MBW-12",
    });
  });

  it("falls back to board order and drops invalid values", () => {
    expect(parse("sort=colour&dir=up&collapsed=&task=not-a-key")).toEqual({
      sort: "board",
      dir: undefined,
      collapsed: [],
      task: undefined,
    });
  });

  it("leaves defaults out of the URL and round-trips the rest", () => {
    const state = parse("sort=priority&collapsed=x&task=WEB-3");
    const query = toSearchParams(listStateToSearch(state)).toString();
    expect(query).toBe("sort=priority&collapsed=x&task=WEB-3");
    expect(toSearchParams(listStateToSearch(parse(""))).toString()).toBe("");
  });
});
