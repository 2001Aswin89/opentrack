import { describe, expect, it } from "vitest";

import { setupLocal } from "./testing";

/** M2.5 step 2: the statuses editor's store rules (docs/TEST-PLAN.md S19-02, S19-05, S19-08). */

async function setup() {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  const { statuses } = await local.projects.get("WEB");
  const [backlog, todo, doing, done] = statuses;
  if (!backlog || !todo || !doing || !done) throw new Error("default statuses missing");
  const task = (title: string, statusId: string) =>
    local.tasks.create({ projectId: project.id, title, statusId });
  return { local, project, backlog, todo, doing, done, task };
}

const statusOf = async (local: ReturnType<typeof setupLocal>, id: string) =>
  (await local.projects.get("WEB")).statuses.find((s) => s.id === id);

describe("S19-08 statuses in the browser store", () => {
  it("renames with a version check, and keeps names unique within a project", async () => {
    const { local, backlog, todo } = await setup();
    const renamed = await local.statuses.update(backlog.id, { name: " Ideas ", version: 1 });
    expect(renamed).toMatchObject({ name: "Ideas", version: 2 });
    await expect(
      local.statuses.update(backlog.id, { name: "Later", version: 1 }),
    ).rejects.toMatchObject({ code: "version_conflict" });
    await expect(
      local.statuses.update(todo.id, { name: "Ideas", version: todo.version }),
    ).rejects.toMatchObject({ code: "status_name_taken" });
    await expect(
      local.statuses.update(todo.id, { name: "", version: todo.version }),
    ).rejects.toMatchObject({ code: "validation_failed" });

    // Another project may use the same name.
    await local.projects.create({ name: "Shop", key: "SHOP" });
    const shop = await local.projects.get("SHOP");
    const first = shop.statuses[0];
    if (!first) throw new Error("no status");
    await expect(
      local.statuses.update(first.id, { name: "Ideas", version: first.version }),
    ).resolves.toMatchObject({ name: "Ideas" });
  });

  it("archived projects' statuses cannot change", async () => {
    const { local, project, backlog } = await setup();
    await local.projects.setArchived(project.id, true);
    await expect(
      local.statuses.update(backlog.id, { name: "Ideas", version: 1 }),
    ).rejects.toMatchObject({ code: "project_archived" });
  });
});

describe("S19-02 a category change makes the status's tasks done or not done", () => {
  it("sets and clears completion with the category", async () => {
    const { local, doing, task } = await setup();
    const brief = await task("Brief", doing.id);
    expect((await local.tasks.get(brief.id)).completedAt).toBeNull();

    await local.statuses.update(doing.id, { category: "done", version: 1 });
    const completed = (await local.tasks.get(brief.id)).completedAt;
    expect(completed).not.toBeNull();
    expect((await statusOf(local, doing.id))?.category).toBe("done");

    await local.statuses.update(doing.id, { category: "todo", version: 2 });
    expect((await local.tasks.get(brief.id)).completedAt).toBeNull();
  });
});

describe("S19-05 deleting a status moves its tasks first", () => {
  it("moves every task, deleted ones too, to the end of the chosen status, in order", async () => {
    const { local, backlog, todo, task } = await setup();
    const existing = await task("Already here", todo.id);
    const a = await task("First", backlog.id);
    const b = await task("Second", backlog.id);
    const gone = await task("Deleted", backlog.id);
    await local.tasks.remove(gone.id);

    await local.statuses.remove(backlog.id, { moveTasksTo: todo.id });

    const { statuses } = await local.projects.get("WEB");
    expect(statuses.map((s) => s.name)).toEqual(["To do", "In progress", "Done"]);
    const column = await local.tasks.list({ projectId: existing.projectId, statusId: todo.id });
    expect(column.data.map((t) => t.title)).toEqual(["Already here", "First", "Second"]);
    expect(local.store.read().tasks.find((t) => t.id === gone.id)?.statusId).toBe(todo.id);

    const history = await local.tasks.activity(a.id);
    expect(history.map((entry) => entry.payload)).toContainEqual({
      type: "task.moved",
      fromStatus: { id: backlog.id, name: "Backlog" },
      toStatus: { id: todo.id, name: "To do" },
      reason: "status_deleted",
    });
    expect(await local.tasks.activity(b.id)).not.toHaveLength(0);
  });

  it("completes tasks moved into a done status", async () => {
    const { local, backlog, done, task } = await setup();
    const a = await task("First", backlog.id);
    await local.statuses.remove(backlog.id, { moveTasksTo: done.id });
    expect((await local.tasks.get(a.id)).completedAt).not.toBeNull();
  });

  it("refuses the last status, and moving tasks into the status being deleted", async () => {
    const { local, backlog, todo, doing, done } = await setup();
    await expect(
      local.statuses.remove(backlog.id, { moveTasksTo: backlog.id }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await local.statuses.remove(backlog.id, { moveTasksTo: todo.id });
    await local.statuses.remove(todo.id, { moveTasksTo: doing.id });
    await local.statuses.remove(doing.id, { moveTasksTo: done.id });
    await expect(local.statuses.remove(done.id, { moveTasksTo: done.id })).rejects.toMatchObject({
      code: "last_status",
    });
  });
});
