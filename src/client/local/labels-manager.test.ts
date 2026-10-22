import { describe, expect, it } from "vitest";

import { setupLocal } from "./testing";

/** M2.5 step 1: the labels manager's store rules (docs/TEST-PLAN.md S18-07). */

async function setup() {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  const admin = await local.labels.create({ name: "Admin", color: "red" });
  const design = await local.labels.create({ name: "Design" });
  const first = await local.tasks.create({ projectId: project.id, title: "Brief" });
  const second = await local.tasks.create({ projectId: project.id, title: "Logo" });
  await local.tasks.setLabels(first.id, [admin.id, design.id]);
  await local.tasks.setLabels(second.id, [admin.id]);
  return { local, admin, design, first, second };
}

describe("S18-07 labels in the browser store", () => {
  it("counts the tasks that use each label, leaving deleted tasks out", async () => {
    const { local, second } = await setup();
    await local.tasks.remove(second.id);
    const labels = await local.labels.list({ includeCounts: true });
    expect(labels.map((l) => [l.name, l.taskCount])).toEqual([
      ["Admin", 1],
      ["Design", 1],
    ]);
    expect((await local.labels.list())[0]).not.toHaveProperty("taskCount");
  });

  it("renames and recolours, and refuses an edit based on an older version", async () => {
    const { local, admin, first } = await setup();
    const renamed = await local.labels.update(admin.id, { name: " Paperwork ", version: 1 });
    expect(renamed).toMatchObject({ name: "Paperwork", color: "red", version: 2 });
    await expect(
      local.labels.update(admin.id, { color: "blue", version: 1 }),
    ).rejects.toMatchObject({ code: "version_conflict" });
    const recoloured = await local.labels.update(admin.id, { color: "blue", version: 2 });
    expect(recoloured).toMatchObject({ name: "Paperwork", color: "blue", version: 3 });
    expect((await local.tasks.get(first.id)).labels.map((l) => l.name)).toContain("Paperwork");
  });

  it("keeps names unique ignoring case, but lets a label keep its own name", async () => {
    const { local, admin } = await setup();
    await expect(
      local.labels.update(admin.id, { name: "design", version: 1 }),
    ).rejects.toMatchObject({ code: "label_exists" });
    await expect(local.labels.create({ name: "ADMIN" })).rejects.toMatchObject({
      code: "label_exists",
    });
    await expect(
      local.labels.update(admin.id, { name: "ADMIN", version: 1 }),
    ).resolves.toMatchObject({ name: "ADMIN" });
    await expect(local.labels.update(admin.id, { name: "  ", version: 2 })).rejects.toMatchObject({
      code: "validation_failed",
    });
  });

  it("deleting a label takes it off every task, deleted ones too, and history keeps its name", async () => {
    const { local, admin, first, second } = await setup();
    await local.tasks.remove(second.id);
    await local.labels.remove(admin.id);
    expect((await local.labels.list()).map((l) => l.name)).toEqual(["Design"]);
    expect((await local.tasks.get(first.id)).labels.map((l) => l.name)).toEqual(["Design"]);
    const stored = local.store.read().tasks.find((t) => t.id === second.id);
    expect(stored?.labelIds).toEqual([]);
    const history = JSON.stringify(await local.tasks.activity(first.id));
    expect(history).toContain("Admin");
    await expect(local.labels.remove(admin.id)).rejects.toMatchObject({ code: "not_found" });
  });
});
