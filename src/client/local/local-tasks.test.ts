import { describe, expect, it } from "vitest";

import { compareKeys } from "@/shared/domain/ordering";
import { isAppError } from "@/shared/errors";

import { setupLocal } from "./testing";

async function withProject() {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  const { statuses } = await local.projects.get("WEB");
  const [backlog, todo, inProgress, done] = statuses.map((s) => s.id) as [
    string,
    string,
    string,
    string,
  ];
  const create = (title: string, extra: Record<string, unknown> = {}) =>
    local.tasks.create({ projectId: project.id, title, ...extra });
  return { ...local, project, status: { backlog, todo, inProgress, done }, create };
}

describe("creating tasks", () => {
  it("S2-08 numbers tasks per project and starts them in the first status", async () => {
    const { create, status } = await withProject();
    const first = await create("Design the home page");
    const second = await create("Set up hosting");
    expect(first).toMatchObject({ key: "WEB-1", number: 1, statusId: status.backlog });
    expect(second.key).toBe("WEB-2");
    expect(compareKeys(first.position, second.position)).toBeLessThan(0);
    expect(first).toMatchObject({ textVersion: 1, completedAt: null, labels: [] });
  });

  it("sets completedAt for a task created as done", async () => {
    const { create, status, clock } = await withProject();
    const task = await create("Collect the menu", { statusId: status.done });
    expect(task.completedAt).toBe(clock.now().toISOString());
  });

  it("S2-10 records a created entry in the activity", async () => {
    const { create, tasks } = await withProject();
    const task = await create("Design the home page");
    expect(await tasks.activity(task.id)).toMatchObject([
      { payload: { type: "task.created", title: "Design the home page" } },
    ]);
  });

  it("S2-09 rejects statuses, labels and assignees that do not belong", async () => {
    const { create } = await withProject();
    const other = "10000000-0000-7000-8000-999999999999";
    for (const extra of [{ statusId: other }, { labelIds: [other] }, { assigneeId: other }]) {
      await expect(create("Task", extra)).rejects.toSatisfy((error) =>
        isAppError(error, "validation_failed"),
      );
    }
  });

  it("S2-05 counts subtasks and allows only one level", async () => {
    const { create, tasks, status } = await withProject();
    const parent = await create("Design the home page");
    const child = await create("Hero section", { parentId: parent.id, statusId: status.done });
    await create("Menu grid", { parentId: parent.id });

    expect(await tasks.get(parent.id)).toMatchObject({ subtaskCount: 2, subtaskDoneCount: 1 });
    await expect(create("Too deep", { parentId: child.id })).rejects.toSatisfy(
      (error) =>
        isAppError(error, "validation_failed") && error.fieldErrors[0]?.message === "too_deep",
    );
  });

  it("S3-15 rejects writes to an archived project", async () => {
    const { create, store, clock } = await withProject();
    store.update((d) => ({
      ...d,
      projects: d.projects.map((p) => ({ ...p, archivedAt: clock.now().toISOString() })),
    }));
    await expect(create("Task")).rejects.toSatisfy((error) =>
      isAppError(error, "project_archived"),
    );
  });
});

describe("finding tasks", () => {
  it("finds a task by key, ignoring case", async () => {
    const { create, tasks } = await withProject();
    const task = await create("Design the home page");
    expect((await tasks.getByKey("web-1")).id).toBe(task.id);
    for (const key of ["WEB-2", "NOPE-1", "not a key"]) {
      await expect(tasks.getByKey(key)).rejects.toSatisfy((error) =>
        isAppError(error, "not_found"),
      );
    }
  });
});

describe("updating tasks", () => {
  it("S2-07 needs the current textVersion to change the title or description", async () => {
    const { create, tasks } = await withProject();
    const task = await create("Design the home page");

    await expect(tasks.update(task.id, { title: "New" })).rejects.toSatisfy((error) =>
      isAppError(error, "validation_failed"),
    );
    const updated = await tasks.update(task.id, { title: "Design the menu page", textVersion: 1 });
    expect(updated).toMatchObject({ title: "Design the menu page", textVersion: 2 });
    await expect(tasks.update(task.id, { title: "Stale", textVersion: 1 })).rejects.toSatisfy(
      (error) => isAppError(error, "version_conflict"),
    );
  });

  it("changes other fields without a textVersion", async () => {
    const { create, tasks } = await withProject();
    const task = await create("Design the home page");
    const updated = await tasks.update(task.id, { priority: 3, dueDate: "2026-10-20" });
    expect(updated).toMatchObject({ priority: 3, dueDate: "2026-10-20", textVersion: 1 });
  });

  it("S2-10 records changed fields, and only description lengths", async () => {
    const { create, tasks, clock } = await withProject();
    const task = await create("Design the home page");
    clock.advance(1000);
    await tasks.update(task.id, { description: "Phone first.", priority: 2, textVersion: 1 });
    const [latest] = await tasks.activity(task.id);
    expect(latest?.payload).toEqual({
      type: "task.updated",
      changes: { priority: { from: 0, to: 2 }, description: { from: 0, to: 12 } },
    });
  });

  it("does nothing when nothing changes", async () => {
    const { create, tasks, clock } = await withProject();
    const task = await create("Design the home page");
    clock.advance(1000);
    const same = await tasks.update(task.id, { title: "Design the home page", textVersion: 1 });
    expect(same).toMatchObject({ textVersion: 1, updatedAt: task.updatedAt });
    expect(await tasks.activity(task.id)).toHaveLength(1);
  });

  it("sets labels and records their names", async () => {
    const { create, tasks, labels, clock } = await withProject();
    const design = await labels.create({ name: "Design", color: "purple" });
    const task = await create("Design the home page");
    clock.advance(1000);
    const updated = await tasks.setLabels(task.id, [design.id, design.id]);
    expect(updated.labels).toEqual([design]);
    const [latest] = await tasks.activity(task.id);
    expect(latest?.payload).toEqual({
      type: "task.updated",
      changes: { labels: { from: [], to: ["Design"] } },
    });
  });

  it("changing the status moves the task to the end of the new column", async () => {
    const { create, tasks, status } = await withProject();
    const existing = await create("Already in progress", { statusId: status.inProgress });
    const task = await create("Design the home page");
    const moved = await tasks.update(task.id, { statusId: status.inProgress, priority: 1 });
    expect(moved).toMatchObject({ statusId: status.inProgress, priority: 1 });
    expect(compareKeys(existing.position, moved.position)).toBeLessThan(0);
  });

  it("S2-09 changes nothing when part of the update is rejected", async () => {
    const { create, tasks, status } = await withProject();
    const task = await create("Design the home page");
    await expect(
      tasks.update(task.id, { statusId: status.done, title: "New", textVersion: 7 }),
    ).rejects.toSatisfy((error) => isAppError(error, "version_conflict"));
    expect((await tasks.get(task.id)).statusId).toBe(status.backlog);
  });
});

describe("moving tasks", () => {
  it("places a task between its neighbours", async () => {
    const { create, tasks, project, status } = await withProject();
    const a = await create("A", { statusId: status.todo });
    const b = await create("B", { statusId: status.todo });
    const c = await create("C");
    await tasks.move(c.id, { statusId: status.todo, afterId: a.id, beforeId: b.id });
    const column = await tasks.list({ projectId: project.id, statusId: status.todo });
    expect(column.data.map((t) => t.title)).toEqual(["A", "C", "B"]);
  });

  it("S2-06 sets completedAt entering done, keeps it within done, and clears it leaving", async () => {
    const { create, tasks, status, clock } = await withProject();
    const task = await create("Send the invoice");
    const done = await tasks.move(task.id, { statusId: status.done });
    expect(done.completedAt).toBe(clock.now().toISOString());
    clock.advance(1000);
    expect((await tasks.move(task.id, { statusId: status.done })).completedAt).toBe(
      done.completedAt,
    );
    expect((await tasks.move(task.id, { statusId: status.todo })).completedAt).toBeNull();
  });

  it("S2-10 records moves between statuses with their names", async () => {
    const { create, tasks, status } = await withProject();
    const task = await create("Send the invoice");
    await tasks.move(task.id, { statusId: status.inProgress });
    const [latest] = await tasks.activity(task.id);
    expect(latest?.payload).toEqual({
      type: "task.moved",
      fromStatus: { id: status.backlog, name: "Backlog" },
      toStatus: { id: status.inProgress, name: "In progress" },
    });
  });

  it("S2-03 renormalises a column whose neighbours share a key", async () => {
    const { create, tasks, store, project, status } = await withProject();
    const a = await create("A");
    const b = await create("B");
    const c = await create("C", { statusId: status.todo });
    store.update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === b.id ? { ...t, position: a.position } : t)),
    }));
    await tasks.move(c.id, { statusId: status.backlog, afterId: a.id, beforeId: b.id });
    const column = await tasks.list({ projectId: project.id, statusId: status.backlog });
    expect(column.data.map((t) => t.title)).toEqual(["A", "C", "B"]);
    const positions = column.data.map((t) => t.position);
    expect(new Set(positions).size).toBe(3);
  });
});

describe("deleting tasks", () => {
  it("S2-11 S2-08 removes the task and its subtasks and never reuses the number", async () => {
    const { create, tasks, project } = await withProject();
    const parent = await create("Design the home page");
    const child = await create("Hero section", { parentId: parent.id });
    await tasks.remove(parent.id);

    await expect(tasks.get(child.id)).rejects.toSatisfy((error) => isAppError(error, "not_found"));
    expect((await tasks.list({ projectId: project.id })).data).toEqual([]);
    expect((await create("Next")).key).toBe("WEB-3");
  });
});
