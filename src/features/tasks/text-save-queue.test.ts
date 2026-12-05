import { describe, expect, it } from "vitest";

import { isAppError } from "@/shared/errors";

import { setupLocal } from "@/client/local/testing";

import { createTextSaveQueue } from "./text-save-queue";

async function withTask() {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  const task = await local.tasks.create({ projectId: project.id, title: "Design the home page" });
  return { local, task };
}

describe("S4-13 text save queue", () => {
  it("runs a title save and a description save made back to back without a conflict", async () => {
    const { local, task } = await withTask();
    const queue = createTextSaveQueue({
      initialVersion: task.textVersion,
      save: (fields, textVersion) => local.tasks.update(task.id, { ...fields, textVersion }),
    });

    const title = queue.enqueue({ title: "Design the menu page" });
    const description = queue.enqueue({ description: "Phone first." });
    await expect(title).resolves.toMatchObject({ textVersion: 2 });
    await expect(description).resolves.toMatchObject({ textVersion: 3 });
    expect(queue.version).toBe(3);
    expect(await local.tasks.get(task.id)).toMatchObject({
      title: "Design the menu page",
      description: "Phone first.",
    });
  });

  it("rejects a save based on a version changed elsewhere, and keeps going after it", async () => {
    const { local, task } = await withTask();
    const queue = createTextSaveQueue({
      initialVersion: task.textVersion,
      save: (fields, textVersion) => local.tasks.update(task.id, { ...fields, textVersion }),
    });
    // Another tab edits the title first.
    await local.tasks.update(task.id, { title: "Changed elsewhere", textVersion: 1 });

    await expect(queue.enqueue({ description: "Mine" })).rejects.toSatisfy((error) =>
      isAppError(error, "version_conflict"),
    );
    // "Keep my change": continue from the current version.
    queue.setVersion((await local.tasks.get(task.id)).textVersion);
    await expect(queue.enqueue({ description: "Mine" })).resolves.toMatchObject({
      textVersion: 3,
    });
    await queue.idle();
  });
});
