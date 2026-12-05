import { describe, expect, it } from "vitest";

import { t } from "@/lib/i18n";
import { isAppError } from "@/shared/errors";
import { PROJECT_TEMPLATES } from "@/shared/templates";

import { setupLocal } from "./local/testing";
import { createProjectFromTemplate } from "./templates";

const template = (id: string) => {
  const found = PROJECT_TEMPLATES.find((tpl) => tpl.id === id);
  if (!found) throw new Error(`No template ${id}`);
  return found;
};

describe("project templates", () => {
  it("S3-09 adds the client template's status before Done and puts tasks in their statuses", async () => {
    const local = setupLocal();
    const project = await createProjectFromTemplate(
      local,
      template("client-project"),
      { name: "Website for Asha", key: "ASHA" },
      t,
    );
    const { statuses } = await local.projects.get(project.id);
    expect(statuses.map((s) => s.name)).toEqual([
      "Backlog",
      "To do",
      "In progress",
      "Waiting on client",
      "Done",
    ]);
    const waiting = statuses[3];
    const tasks = await local.tasks.list({ projectId: project.id, statusId: waiting?.id });
    expect(tasks.data.map((task) => task.title)).toEqual(["Collect feedback on the draft"]);
    const all = await local.tasks.list({ projectId: project.id });
    expect(all.data).toHaveLength(template("client-project").tasks.length);
  });

  it("S3-10 resolves every template task to a status", async () => {
    for (const tpl of PROJECT_TEMPLATES) {
      const local = setupLocal();
      const project = await createProjectFromTemplate(local, tpl, { name: t(tpl.name) }, t);
      const board = await local.projects.board(project.id);
      const total = board.columns.reduce((sum, c) => sum + c.count, 0);
      expect(total).toBe(tpl.tasks.length);
      // Every task given a non-default status landed outside the first column.
      const firstColumn = board.columns[0]?.count ?? 0;
      expect(firstColumn).toBe(tpl.tasks.filter((task) => task.status === "status.backlog").length);
    }
  });
});

describe("project editing and archiving", () => {
  it("S3-12 S3-13 updates details with the current version and rejects stale edits", async () => {
    const { projects } = setupLocal();
    const created = await projects.create({ name: "Website", key: "WEB" });
    const updated = await projects.update(created.id, { name: "Website refresh", version: 1 });
    expect(updated).toMatchObject({ name: "Website refresh", key: "WEB", version: 2 });
    await expect(projects.update(created.id, { color: "red", version: 1 })).rejects.toSatisfy(
      (error) => isAppError(error, "version_conflict"),
    );
  });

  it("S3-15 archives and restores, and archived projects are read-only", async () => {
    const { projects, tasks, statuses } = setupLocal();
    const created = await projects.create({ name: "Website", key: "WEB" });
    await projects.setArchived(created.id, true);
    expect((await projects.list()).data).toEqual([]);
    expect((await projects.list({ archived: true })).data.map((p) => p.key)).toEqual(["WEB"]);
    for (const write of [
      () => tasks.create({ projectId: created.id, title: "Task" }),
      () => statuses.create(created.id, { name: "Review", category: "active" }),
      () => projects.update(created.id, { name: "New", version: 2 }),
    ]) {
      await expect(write()).rejects.toSatisfy((error) => isAppError(error, "project_archived"));
    }
    const restored = await projects.setArchived(created.id, false);
    expect(restored.archivedAt).toBeNull();
  });

  it("S3-11 counts top-level and open tasks only when asked", async () => {
    const { projects, tasks } = setupLocal();
    const created = await projects.create({ name: "Website", key: "WEB" });
    const { statuses } = await projects.get(created.id);
    const parent = await tasks.create({ projectId: created.id, title: "Open" });
    await tasks.create({ projectId: created.id, title: "Sub", parentId: parent.id });
    await tasks.create({ projectId: created.id, title: "Done", statusId: statuses[3]?.id });
    expect((await projects.list()).data[0]).not.toHaveProperty("taskCount");
    expect((await projects.list({ includeCounts: true })).data[0]).toMatchObject({
      taskCount: 2,
      openTaskCount: 1,
    });
  });

  it("rejects a duplicate status name in the same project", async () => {
    const { projects, statuses } = setupLocal();
    const created = await projects.create({ name: "Website", key: "WEB" });
    await expect(statuses.create(created.id, { name: "Done", category: "done" })).rejects.toSatisfy(
      (error) => isAppError(error, "status_name_taken"),
    );
  });
});
