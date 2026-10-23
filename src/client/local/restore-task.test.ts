import { describe, expect, it } from "vitest";

import { setupLocal } from "./testing";

/** QA round 1: Undo after deleting a task (docs/TEST-PLAN.md S20-05). */

describe("S20-05 restoring a deleted task", () => {
  it("brings back the task and the subtasks deleted with it, and says so in its history", async () => {
    const local = setupLocal();
    const project = await local.projects.create({ name: "Website", key: "WEB" });
    const parent = await local.tasks.create({ projectId: project.id, title: "Launch" });
    const kept = await local.tasks.create({
      projectId: project.id,
      title: "Write copy",
      parentId: parent.id,
    });
    const dropped = await local.tasks.create({
      projectId: project.id,
      title: "Old idea",
      parentId: parent.id,
    });
    // Deleted on its own earlier: stays deleted.
    await local.tasks.remove(dropped.id);
    local.clock.advance(1000);
    await local.tasks.remove(parent.id);
    await expect(local.tasks.get(parent.id)).rejects.toMatchObject({ code: "not_found" });

    local.clock.advance(1000);
    const restored = await local.tasks.restore(parent.id);
    expect(restored).toMatchObject({ key: parent.key, title: "Launch" });
    await expect(local.tasks.get(kept.id)).resolves.toMatchObject({ title: "Write copy" });
    await expect(local.tasks.get(dropped.id)).rejects.toMatchObject({ code: "not_found" });

    const history = (await local.tasks.activity(parent.id)).map((entry) => entry.payload.type);
    expect(history.slice(0, 2)).toEqual(["task.restored", "task.deleted"]);
  });

  it("leaves a task that was never deleted as it is", async () => {
    const local = setupLocal();
    const project = await local.projects.create({ name: "Website", key: "WEB" });
    const task = await local.tasks.create({ projectId: project.id, title: "Launch" });
    await expect(local.tasks.restore(task.id)).resolves.toMatchObject({ title: "Launch" });
    expect((await local.tasks.activity(task.id)).map((entry) => entry.payload.type)).toEqual([
      "task.created",
    ]);
  });
});
