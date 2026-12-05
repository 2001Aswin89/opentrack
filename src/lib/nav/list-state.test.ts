import { describe, expect, it } from "vitest";

import {
  hasFilters,
  listStateToSearch,
  NO_FILTERS,
  parseListState,
  toTaskFilter,
} from "./list-state";
import { toSearchParams } from "./routes";

const parse = (query: string) => parseListState(new URLSearchParams(query));

describe("S4-03 S4-27 list state in the URL", () => {
  it("reads sort, direction, collapsed groups and the open task", () => {
    expect(parse("sort=due&dir=desc&collapsed=a,b&task=mbw-12")).toEqual({
      ...NO_FILTERS,
      sort: "due",
      dir: "desc",
      group: "status",
      collapsed: ["a", "b"],
      task: "MBW-12",
    });
  });

  it("falls back to board order and drops invalid values", () => {
    expect(parse("sort=colour&dir=up&collapsed=&task=not-a-key")).toEqual({
      ...NO_FILTERS,
      sort: "board",
      dir: undefined,
      group: "status",
      collapsed: [],
      task: undefined,
    });
  });

  it("S11-01 reads the grouping, falling back to status, and keeps it out of the URL by default", () => {
    expect(parse("group=priority").group).toBe("priority");
    expect(parse("group=none").group).toBe("none");
    expect(parse("group=assignee").group).toBe("status");
    expect(toSearchParams(listStateToSearch(parse("group=none"))).toString()).toBe("group=none");
    expect(toSearchParams(listStateToSearch(parse("group=status"))).toString()).toBe("");
  });

  it("leaves defaults out of the URL and round-trips the rest", () => {
    const state = parse("sort=priority&collapsed=x&task=WEB-3");
    const query = toSearchParams(listStateToSearch(state)).toString();
    expect(query).toBe("sort=priority&collapsed=x&task=WEB-3");
    expect(toSearchParams(listStateToSearch(parse(""))).toString()).toBe("");
  });
});

describe("S5-07 filters in the URL", () => {
  const id = "10000000-0000-7000-8000-000000000001";

  it("reads search, status, priority, label and due filters", () => {
    expect(parse(`q=menu&status=${id}&priority=4,2&label=${id}&due=overdue`)).toMatchObject({
      q: "menu",
      status: [id],
      priority: [4, 2],
      label: [id],
      due: "overdue",
    });
  });

  it("ignores invalid values", () => {
    expect(parse("status=nope&priority=9,x,3,3&label=1&due=someday")).toMatchObject({
      status: [],
      priority: [3],
      label: [],
      due: undefined,
    });
    expect(parse(`q=${"a".repeat(500)}`).q).toHaveLength(200);
  });

  it("round-trips filters and knows when any are active", () => {
    const state = parse(`q=menu&priority=4&due=week`);
    expect(toSearchParams(listStateToSearch(state)).toString()).toBe("q=menu&priority=4&due=week");
    expect(hasFilters(state)).toBe(true);
    expect(hasFilters(parse("sort=due"))).toBe(false);
  });

  it("builds the repository filter with the viewer's date for due filters", () => {
    const filter = toTaskFilter(parse("q=menu&due=today"), "p1", "2026-10-20");
    expect(filter).toMatchObject({ projectId: "p1", q: "menu", due: "today", today: "2026-10-20" });
    expect(toTaskFilter(parse(""), "p1", "2026-10-20").today).toBeUndefined();
  });
});
