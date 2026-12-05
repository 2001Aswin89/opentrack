import { describe, expect, it } from "vitest";

import { parseListState } from "@/lib/nav/list-state";

import { applyView, parseViews, viewSearch, withView } from "./saved-views";

const STATUS = "0198c4e2-6a5b-7c3d-8e9f-0a1b2c3d4e5f";
const state = (search: string) => parseListState(new URLSearchParams(search));

describe("S59-01 a saved view", () => {
  it("keeps filters, search, sort and grouping, not the open task or collapsed groups", () => {
    const now = state(
      `q=invoice&priority=4,3&due=week&sort=due&dir=asc&group=priority&status=${STATUS}&collapsed=priority-0&task=MBW-5`,
    );
    const search = viewSearch(now);
    expect(search).not.toMatch(/task=|collapsed=/);
    const back = applyView({ id: "v", name: "Urgent", search }, state("task=ATL-1"));
    expect(back).toEqual({ ...now, collapsed: [], task: "ATL-1" });
  });

  it("gives the same text for the same state, whatever order it was written in", () => {
    expect(viewSearch(state("due=week&priority=4"))).toBe(viewSearch(state("priority=4&due=week")));
    expect(viewSearch(state(""))).toBe("");
  });

  it("ignores stored views that cannot be read, and keeps at most 20", () => {
    expect(parseViews("not json")).toEqual([]);
    expect(parseViews('{"id":"a"}')).toEqual([]);
    const good = { id: "a", name: "Mine", search: "due=week" };
    expect(parseViews(JSON.stringify([good, { id: "b" }, { ...good, name: "" }]))).toEqual([good]);
    const many = Array.from({ length: 25 }, (_, i) => ({ ...good, id: `v${i}`, name: `V${i}` }));
    expect(parseViews(JSON.stringify(many))).toHaveLength(20);
  });

  it("replaces a view saved again under the same name, in any case, keeping its place", () => {
    const views = [
      { id: "a", name: "Urgent", search: "priority=4" },
      { id: "b", name: "Waiting", search: "q=waiting" },
    ];
    expect(withView(views, { id: "new", name: "urgent", search: "priority=4,3" })).toEqual([
      { id: "a", name: "urgent", search: "priority=4,3" },
      views[1],
    ]);
    expect(withView(views, { id: "c", name: "Mine", search: "" })).toHaveLength(3);
  });
});
