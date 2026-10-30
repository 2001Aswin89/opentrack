import { describe, expect, it } from "vitest";

import type { TaskFilter } from "./schemas/task";
import { filterToSearch, searchToFilter } from "./task-query";

const UUID_A = "10000000-0000-7000-8000-000000000001";
const UUID_B = "10000000-0000-7000-8000-000000000002";

describe("S24-07 a task filter as a query string", () => {
  it("reads back what it wrote, for every field", () => {
    const filter: TaskFilter = {
      projectId: UUID_A,
      statusId: UUID_B,
      statusIds: [UUID_A, UUID_B],
      priority: [2, 4],
      labelId: [UUID_B],
      assigneeId: "me",
      q: "cake & icing, 100%",
      due: "week",
      today: "2026-10-30",
      parentId: "none",
      sort: "due",
      dir: "desc",
    };
    const params = filterToSearch(filter, { limit: 25, cursor: "50", perColumn: 10 });
    const read = searchToFilter(new URLSearchParams(params.toString()));
    expect(read.filter).toEqual(filter);
    expect(read).toMatchObject({ limit: 25, cursor: "50", perColumn: 10 });
  });

  it("leaves out what is not set, and empty lists", () => {
    const params = filterToSearch({ projectId: UUID_A, priority: [], labelId: [], q: "" });
    expect(params.toString()).toBe(`projectId=${UUID_A}`);
    expect(searchToFilter(params)).toEqual({
      filter: { projectId: UUID_A },
      limit: undefined,
      cursor: undefined,
      perColumn: undefined,
    });
  });

  it("keeps a priority that is not a number as one, for the schema to refuse", () => {
    const { filter } = searchToFilter(new URLSearchParams("priority=2,high"));
    expect(filter.priority).toEqual([2, NaN]);
  });
});
