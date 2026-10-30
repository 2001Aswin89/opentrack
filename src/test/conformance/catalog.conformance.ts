import { describe, expect, it } from "vitest";

import type { LabelRepository, ProjectRepository, StatusRepository } from "@/client/repositories";
import { isAppError } from "@/shared/errors";

/**
 * Behaviour that every implementation of the project, status and label repositories must share
 * (LLD-backend 14, step 6): the browser store the demo runs on, and the server on Postgres. The
 * same tests run against both, so the demo never promises what the server will not do.
 *
 * Tests that need tasks join this suite with the task repository.
 */

export type CatalogSubject = {
  projects: Pick<ProjectRepository, "list" | "get" | "create" | "update" | "setArchived">;
  statuses: StatusRepository;
  labels: LabelRepository;
  /** The clock the implementation reads. */
  clock: { now(): Date; advance(ms: number): void };
};

const failsWith = (code: Parameters<typeof isAppError>[1]) => (error: unknown) =>
  isAppError(error, code);

export function describeCatalogConformance(
  implementation: string,
  make: () => Promise<CatalogSubject>,
) {
  describe(`${implementation}: projects`, () => {
    it("creates a project with a suggested key, the next colour and the default statuses", async () => {
      const { projects, clock } = await make();
      const created = await projects.create({ name: "Malabar Bakes website" });
      expect(created).toMatchObject({ key: "MBW", color: "blue", version: 1, archivedAt: null });
      expect(created.createdAt).toBe(clock.now().toISOString());
      const { statuses } = await projects.get("MBW");
      expect(statuses.map((s) => [s.name, s.category])).toEqual([
        ["Backlog", "todo"],
        ["To do", "todo"],
        ["In progress", "active"],
        ["Done", "done"],
      ]);
    });

    it("gives the second project the next colour and a free key", async () => {
      const { projects } = await make();
      await projects.create({ name: "Invoices" });
      expect(await projects.create({ name: "Invoices" })).toMatchObject({
        key: "INV2",
        color: "purple",
      });
    });

    it("rejects a key that is already taken, and an invalid project", async () => {
      const { projects } = await make();
      await projects.create({ name: "Website", key: "WEB" });
      await expect(projects.create({ name: "Other", key: "WEB" })).rejects.toSatisfy(
        failsWith("key_taken"),
      );
      await expect(projects.create({ name: "   " })).rejects.toSatisfy(
        (error) => isAppError(error, "validation_failed") && error.fieldErrors[0]?.path === "name",
      );
    });

    it("finds a project by key, in any letter case, or by id", async () => {
      const { projects } = await make();
      const created = await projects.create({ name: "Website", key: "WEB" });
      expect((await projects.get("web")).id).toBe(created.id);
      expect((await projects.get(created.id)).key).toBe("WEB");
      await expect(projects.get("NOPE")).rejects.toSatisfy(failsWith("not_found"));
    });

    it("lists active projects by name, and archived ones only when asked", async () => {
      const { projects } = await make();
      await projects.create({ name: "Zebra" });
      const apple = await projects.create({ name: "apple" });
      await projects.create({ name: "Mango" });
      expect((await projects.list()).data.map((p) => p.name)).toEqual(["apple", "Mango", "Zebra"]);
      await projects.setArchived(apple.id, true);
      expect((await projects.list()).data.map((p) => p.name)).toEqual(["Mango", "Zebra"]);
      expect((await projects.list({ archived: true })).data.map((p) => p.name)).toEqual(["apple"]);
      expect((await projects.list()).nextCursor).toBeNull();
    });

    it("lists task counts of zero for projects without tasks", async () => {
      const { projects } = await make();
      await projects.create({ name: "Website" });
      expect((await projects.list({ includeCounts: true })).data[0]).toMatchObject({
        taskCount: 0,
        openTaskCount: 0,
      });
    });

    it("updates name, colour and description, checking the version", async () => {
      const { projects, clock } = await make();
      const created = await projects.create({ name: "Website", key: "WEB" });
      clock.advance(1000);
      const updated = await projects.update(created.id, {
        name: "  New site  ",
        color: "teal",
        description: "For the bakery",
        version: 1,
      });
      expect(updated).toMatchObject({
        name: "New site",
        color: "teal",
        description: "For the bakery",
        version: 2,
        key: "WEB",
      });
      expect(updated.updatedAt).toBe(clock.now().toISOString());
      expect(updated.createdAt).toBe(created.createdAt);
      await expect(projects.update(created.id, { name: "Stale", version: 1 })).rejects.toSatisfy(
        failsWith("version_conflict"),
      );
      await expect(projects.update(created.id, { name: "", version: 2 })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
      expect((await projects.get("WEB")).name).toBe("New site");
    });

    it("archives and restores, and an archived project cannot be edited", async () => {
      const { projects } = await make();
      const created = await projects.create({ name: "Website", key: "WEB" });
      const archived = await projects.setArchived(created.id, true);
      expect(archived.archivedAt).not.toBeNull();
      expect(archived.version).toBe(2);
      // Asking again changes nothing, not even the version.
      expect((await projects.setArchived(created.id, true)).version).toBe(2);
      await expect(projects.update(created.id, { name: "Edit", version: 2 })).rejects.toSatisfy(
        failsWith("project_archived"),
      );
      const restored = await projects.setArchived(created.id, false);
      expect(restored).toMatchObject({ archivedAt: null, version: 3 });
      await expect(projects.setArchived("NOPE", true)).rejects.toSatisfy(failsWith("not_found"));
    });
  });

  describe(`${implementation}: statuses`, () => {
    async function website() {
      const subject = await make();
      const project = await subject.projects.create({ name: "Website", key: "WEB" });
      const { statuses } = await subject.projects.get("WEB");
      const [backlog, todo, doing, done] = statuses;
      if (!backlog || !todo || !doing || !done) throw new Error("default statuses missing");
      const names = async () => (await subject.projects.get("WEB")).statuses.map((s) => s.name);
      return { ...subject, project, backlog, todo, doing, done, names };
    }

    it("adds a status at the end, with its own category", async () => {
      const { statuses, project, names } = await website();
      const review = await statuses.create(project.id, { name: " Review ", category: "active" });
      expect(review).toMatchObject({ name: "Review", category: "active", version: 1 });
      expect(await names()).toEqual(["Backlog", "To do", "In progress", "Done", "Review"]);
    });

    it("refuses a name the project already has, but not one another project has", async () => {
      const { statuses, projects, project } = await website();
      await expect(
        statuses.create(project.id, { name: "To do", category: "todo" }),
      ).rejects.toSatisfy(failsWith("status_name_taken"));
      const shop = await projects.create({ name: "Shop", key: "SHOP" });
      await expect(
        statuses.create(shop.id, { name: "Review", category: "active" }),
      ).resolves.toMatchObject({ name: "Review" });
    });

    it("allows 20 statuses in a project and no more", async () => {
      const { statuses, project, names } = await website();
      for (let n = 5; n <= 20; n++) {
        await statuses.create(project.id, { name: `Step ${n}`, category: "todo" });
      }
      expect(await names()).toHaveLength(20);
      await expect(
        statuses.create(project.id, { name: "One more", category: "todo" }),
      ).rejects.toSatisfy(failsWith("validation_failed"));
    });

    it("keeps an archived project's statuses as they are", async () => {
      const { statuses, projects, project, backlog } = await website();
      await projects.setArchived(project.id, true);
      await expect(
        statuses.create(project.id, { name: "New", category: "todo" }),
      ).rejects.toSatisfy(failsWith("project_archived"));
      await expect(statuses.update(backlog.id, { name: "Ideas", version: 1 })).rejects.toSatisfy(
        failsWith("project_archived"),
      );
      await expect(statuses.create("NOPE", { name: "New", category: "todo" })).rejects.toSatisfy(
        failsWith("not_found"),
      );
    });

    it("reorders: after a status, before a status, to the end, and reports the new order", async () => {
      const { statuses, backlog, todo, doing, done, names } = await website();
      expect(
        (await statuses.reorder(done.id, { beforeId: backlog.id })).map((s) => s.name),
      ).toEqual(["Done", "Backlog", "To do", "In progress"]);
      await statuses.reorder(backlog.id, { afterId: doing.id });
      expect(await names()).toEqual(["Done", "To do", "In progress", "Backlog"]);
      await statuses.reorder(todo.id, {});
      expect(await names()).toEqual(["Done", "In progress", "Backlog", "To do"]);
      await expect(statuses.reorder("00000000-0000-7000-8000-000000000000", {})).rejects.toSatisfy(
        failsWith("not_found"),
      );
    });

    it("renames and recategorises with a version check, and keeps names unique", async () => {
      const { statuses, backlog, todo, names } = await website();
      const renamed = await statuses.update(backlog.id, { name: " Ideas ", version: 1 });
      expect(renamed).toMatchObject({ name: "Ideas", version: 2, category: "todo" });
      expect(await names()).toEqual(["Ideas", "To do", "In progress", "Done"]);
      await expect(statuses.update(backlog.id, { name: "Later", version: 1 })).rejects.toSatisfy(
        failsWith("version_conflict"),
      );
      await expect(statuses.update(todo.id, { name: "Ideas", version: 1 })).rejects.toSatisfy(
        failsWith("status_name_taken"),
      );
      await expect(statuses.update(todo.id, { name: "", version: 1 })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
      expect(await statuses.update(todo.id, { category: "active", version: 1 })).toMatchObject({
        category: "active",
        version: 2,
      });
      await expect(statuses.update(todo.id, { name: "Same", version: 2 })).resolves.toMatchObject({
        name: "Same",
      });
    });

    it("deletes a status once its tasks have somewhere to go, and keeps at least one", async () => {
      const { statuses, projects, backlog, todo, doing, done, names } = await website();
      await expect(statuses.remove(backlog.id, { moveTasksTo: backlog.id })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
      const shop = await projects.create({ name: "Shop", key: "SHOP" });
      const foreign = (await projects.get("SHOP")).statuses[0];
      if (!foreign) throw new Error("no status");
      await expect(statuses.remove(backlog.id, { moveTasksTo: foreign.id })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
      expect(shop.key).toBe("SHOP");

      await statuses.remove(backlog.id, { moveTasksTo: todo.id });
      expect(await names()).toEqual(["To do", "In progress", "Done"]);
      await statuses.remove(todo.id, { moveTasksTo: doing.id });
      await statuses.remove(doing.id, { moveTasksTo: done.id });
      await expect(statuses.remove(done.id, { moveTasksTo: done.id })).rejects.toSatisfy(
        failsWith("last_status"),
      );
      await expect(
        statuses.remove("00000000-0000-7000-8000-000000000000", { moveTasksTo: done.id }),
      ).rejects.toSatisfy(failsWith("not_found"));
    });
  });

  describe(`${implementation}: labels`, () => {
    it("creates labels with the default colour and lists them by name", async () => {
      const { labels } = await make();
      await labels.create({ name: "Waiting", color: "yellow" });
      const design = await labels.create({ name: "design" });
      expect(design).toMatchObject({ color: "gray", version: 1 });
      expect((await labels.list()).map((l) => l.name)).toEqual(["design", "Waiting"]);
      expect((await labels.list())[0]).not.toHaveProperty("taskCount");
      expect((await labels.list({ includeCounts: true })).map((l) => l.taskCount)).toEqual([0, 0]);
    });

    it("rejects a name already used, ignoring case, and an empty name", async () => {
      const { labels } = await make();
      await labels.create({ name: "Invoice" });
      await expect(labels.create({ name: " INVOICE " })).rejects.toSatisfy(
        (error) => isAppError(error, "label_exists") && error.fieldErrors[0]?.path === "name",
      );
      await expect(labels.create({ name: " " })).rejects.toSatisfy(failsWith("validation_failed"));
    });

    it("renames and recolours with a version check; a label may change its own letter case", async () => {
      const { labels } = await make();
      const admin = await labels.create({ name: "Admin", color: "red" });
      await labels.create({ name: "Design" });
      expect(await labels.update(admin.id, { name: " Paperwork ", version: 1 })).toMatchObject({
        name: "Paperwork",
        color: "red",
        version: 2,
      });
      await expect(labels.update(admin.id, { color: "blue", version: 1 })).rejects.toSatisfy(
        failsWith("version_conflict"),
      );
      expect(await labels.update(admin.id, { color: "blue", version: 2 })).toMatchObject({
        name: "Paperwork",
        color: "blue",
        version: 3,
      });
      await expect(labels.update(admin.id, { name: "design", version: 3 })).rejects.toSatisfy(
        failsWith("label_exists"),
      );
      await expect(
        labels.update(admin.id, { name: "PAPERWORK", version: 3 }),
      ).resolves.toMatchObject({ name: "PAPERWORK" });
      await expect(labels.update(admin.id, { name: "  ", version: 4 })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
    });

    it("deletes a label, and says so when it is not there", async () => {
      const { labels } = await make();
      const admin = await labels.create({ name: "Admin" });
      await labels.remove(admin.id);
      expect(await labels.list()).toEqual([]);
      await expect(labels.remove(admin.id)).rejects.toSatisfy(failsWith("not_found"));
      await expect(labels.update(admin.id, { name: "X", version: 1 })).rejects.toSatisfy(
        failsWith("not_found"),
      );
    });
  });
}
