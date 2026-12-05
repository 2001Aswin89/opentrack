import { describe, expect, it } from "vitest";

import { addDays, localIsoDate } from "@/shared/dates";
import type { TaskFilter } from "@/shared/schemas/task";

import { DEMO_USER_ID } from "./local-data";
import { setupLocal } from "./testing";

async function withTasks() {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  const { statuses } = await local.projects.get("WEB");
  const [backlog, , , done] = statuses.map((s) => s.id);
  const design = await local.labels.create({ name: "Design" });
  const today = localIsoDate(local.clock.now());
  const create = (title: string, extra: Record<string, unknown> = {}) =>
    local.tasks.create({ projectId: project.id, title, ...extra });

  const overdue = await create("Overdue invoice", { dueDate: addDays(today, -2), priority: 4 });
  await create("Overdue but done", { dueDate: addDays(today, -1), statusId: done });
  const dueToday = await create("Call the client", { dueDate: today, assigneeId: DEMO_USER_ID });
  await create("Next week", { dueDate: addDays(today, 6), labelIds: [design.id], priority: 2 });
  await create("Later", { dueDate: addDays(today, 7), description: "Photos of the cake range" });
  const parent = await create("No due date", { statusId: backlog });
  await create("A subtask", { parentId: parent.id, dueDate: today });

  const titles = async (filter: Omit<TaskFilter, "projectId">) =>
    (await local.tasks.list({ projectId: project.id, ...filter })).data.map((t) => t.title);

  return { ...local, project, design, overdue, dueToday, parent, titles, done };
}

describe("S2-12 task filters", () => {
  it("lists top-level tasks only, unless a parent is given", async () => {
    const { titles, parent } = await withTasks();
    expect(await titles({})).not.toContain("A subtask");
    expect(await titles({ parentId: parent.id })).toEqual(["A subtask"]);
  });

  it("filters by due date, using the viewer's day", async () => {
    const { titles } = await withTasks();
    expect(await titles({ due: "overdue" })).toEqual(["Overdue invoice"]);
    expect(await titles({ due: "today" })).toEqual(["Call the client"]);
    expect(await titles({ due: "week" })).toEqual(["Call the client", "Next week"]);
    expect(await titles({ due: "none" })).toEqual(["No due date"]);
  });

  it("filters by priority, label, assignee and text", async () => {
    const { titles, design } = await withTasks();
    expect(await titles({ priority: [2, 4] })).toEqual(["Overdue invoice", "Next week"]);
    expect(await titles({ labelId: [design.id] })).toEqual(["Next week"]);
    expect(await titles({ assigneeId: "me" })).toEqual(["Call the client"]);
    expect(await titles({ assigneeId: "none" })).not.toContain("Call the client");
    expect(await titles({ q: "CAKE" })).toEqual(["Later"]);
  });
});

describe("S2-13 task sorting and pages", () => {
  it("sorts by due date with undated tasks last, in both directions", async () => {
    const { titles } = await withTasks();
    const ascending = await titles({ sort: "due" });
    expect(ascending.at(0)).toBe("Overdue invoice");
    expect(ascending.at(-1)).toBe("No due date");
    const descending = await titles({ sort: "due", dir: "desc" });
    expect(descending.at(0)).toBe("Later");
    expect(descending.at(-1)).toBe("No due date");
  });

  it("sorts by priority, highest first", async () => {
    const { titles } = await withTasks();
    expect((await titles({ sort: "priority" })).slice(0, 2)).toEqual([
      "Overdue invoice",
      "Next week",
    ]);
  });

  it("pages through results with a cursor", async () => {
    const { tasks, project } = await withTasks();
    const first = await tasks.list({ projectId: project.id }, { limit: 4 });
    expect(first.data).toHaveLength(4);
    const rest = await tasks.list(
      { projectId: project.id },
      { limit: 4, cursor: first.nextCursor ?? undefined },
    );
    expect(rest.data).toHaveLength(2);
    expect(rest.nextCursor).toBeNull();
  });
});

describe("S2-14 board", () => {
  it("returns every status column with its count and first tasks", async () => {
    const { projects, project } = await withTasks();
    const board = await projects.board(project.id, {}, 2);
    expect(board.columns.map((c) => c.count)).toEqual([5, 0, 0, 1]);
    const [backlog] = board.columns;
    expect(backlog?.tasks).toHaveLength(2);
    expect(backlog?.nextCursor).toBe("2");
  });

  it("applies filters to every column", async () => {
    const { projects, project } = await withTasks();
    const board = await projects.board(project.id, { due: "overdue" });
    expect(board.columns.map((c) => c.count)).toEqual([1, 0, 0, 0]);
  });
});

describe("S4-04 sort ties", () => {
  it("keeps board order between tasks with the same due date", async () => {
    const local = setupLocal();
    const project = await local.projects.create({ name: "Website", key: "WEB" });
    for (const title of ["First", "Second", "Third"]) {
      await local.tasks.create({ projectId: project.id, title, dueDate: "2026-11-01" });
    }
    const { data } = await local.tasks.list({ projectId: project.id, sort: "due" });
    expect(data.map((t) => t.title)).toEqual(["First", "Second", "Third"]);
    const desc = await local.tasks.list({ projectId: project.id, sort: "due", dir: "desc" });
    expect(desc.data.map((t) => t.title)).toEqual(["First", "Second", "Third"]);
  });
});
