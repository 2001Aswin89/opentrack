import { describe, expect, it } from "vitest";

import type { Repositories } from "@/client/repositories";
import { addDays, localIsoDate } from "@/shared/dates";
import { compareKeys } from "@/shared/domain/ordering";
import { isAppError } from "@/shared/errors";
import type { TaskFilter } from "@/shared/schemas/task";

/**
 * Task behaviour that every implementation of the task repository must share: the browser store
 * the demo runs on, and the server on Postgres (LLD-backend 14, step 6). Ported from the browser
 * store's own tests, so the demo never promises what the server will not do.
 */

export type TasksSubject = Repositories & {
  clock: { now(): Date; advance(ms: number): void };
  /** The one person using the workspace: "me" in filters, and the only valid assignee. */
  me: string;
};

const failsWith = (code: Parameters<typeof isAppError>[1]) => (error: unknown) =>
  isAppError(error, code);

export function describeTasksConformance(
  implementation: string,
  make: () => Promise<TasksSubject>,
) {
  async function withProject() {
    const subject = await make();
    const project = await subject.projects.create({ name: "Website", key: "WEB" });
    const { statuses } = await subject.projects.get("WEB");
    const [backlog, todo, inProgress, done] = statuses.map((s) => s.id) as [
      string,
      string,
      string,
      string,
    ];
    const create = (title: string, extra: Record<string, unknown> = {}) =>
      subject.tasks.create({ projectId: project.id, title, ...extra });
    return { ...subject, project, status: { backlog, todo, inProgress, done }, create };
  }

  const OTHER = "10000000-0000-7000-8000-999999999999";

  describe(`${implementation}: creating tasks`, () => {
    it("numbers tasks per project and starts them in the first status", async () => {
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

    it("records a created entry in the activity", async () => {
      const { create, tasks } = await withProject();
      const task = await create("Design the home page");
      expect(await tasks.activity(task.id)).toMatchObject([
        { payload: { type: "task.created", title: "Design the home page" } },
      ]);
    });

    it("keeps the details it was given, labels in the order given", async () => {
      const { create, labels, me } = await withProject();
      const design = await labels.create({ name: "Design" });
      const urgent = await labels.create({ name: "Urgent" });
      const task = await create("Print the menus", {
        description: "Twenty copies",
        priority: 3,
        dueDate: "2026-11-01",
        assigneeId: me,
        labelIds: [urgent.id, design.id, urgent.id],
      });
      expect(task).toMatchObject({
        description: "Twenty copies",
        priority: 3,
        dueDate: "2026-11-01",
        assigneeId: me,
      });
      expect(task.labels.map((l) => l.name)).toEqual(["Urgent", "Design"]);
    });

    it("rejects statuses, labels and assignees that do not belong", async () => {
      const { create } = await withProject();
      for (const extra of [{ statusId: OTHER }, { labelIds: [OTHER] }, { assigneeId: OTHER }]) {
        await expect(create("Task", extra)).rejects.toSatisfy(failsWith("validation_failed"));
      }
      await expect(create("   ")).rejects.toSatisfy(failsWith("validation_failed"));
    });

    it("refuses a status of another project", async () => {
      const { create, projects } = await withProject();
      await projects.create({ name: "Shop", key: "SHOP" });
      const foreign = (await projects.get("SHOP")).statuses[0];
      await expect(create("Task", { statusId: foreign?.id })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
    });

    it("counts subtasks and allows only one level", async () => {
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

    it("keeps a subtask in its parent's project", async () => {
      const { create, tasks, projects } = await withProject();
      const parent = await create("Design the home page");
      const shop = await projects.create({ name: "Shop", key: "SHOP" });
      await expect(
        tasks.create({ projectId: shop.id, title: "Elsewhere", parentId: parent.id }),
      ).rejects.toSatisfy(
        (error) =>
          isAppError(error, "validation_failed") &&
          error.fieldErrors[0]?.message === "other_project",
      );
    });

    it("rejects writes to an archived project", async () => {
      const { create, projects, project, tasks, status } = await withProject();
      const task = await create("Before");
      await projects.setArchived(project.id, true);
      await expect(create("Task")).rejects.toSatisfy(failsWith("project_archived"));
      await expect(tasks.update(task.id, { priority: 1 })).rejects.toSatisfy(
        failsWith("project_archived"),
      );
      await expect(tasks.move(task.id, { statusId: status.todo })).rejects.toSatisfy(
        failsWith("project_archived"),
      );
      await expect(tasks.remove(task.id)).rejects.toSatisfy(failsWith("project_archived"));
    });
  });

  describe(`${implementation}: finding tasks`, () => {
    it("finds a task by key, ignoring case", async () => {
      const { create, tasks } = await withProject();
      const task = await create("Design the home page");
      expect((await tasks.getByKey("web-1")).id).toBe(task.id);
      for (const key of ["WEB-2", "NOPE-1", "not a key"]) {
        await expect(tasks.getByKey(key)).rejects.toSatisfy(failsWith("not_found"));
      }
      await expect(tasks.get(OTHER)).rejects.toSatisfy(failsWith("not_found"));
    });
  });

  describe(`${implementation}: updating tasks`, () => {
    it("needs the current textVersion to change the title or description", async () => {
      const { create, tasks } = await withProject();
      const task = await create("Design the home page");
      await expect(tasks.update(task.id, { title: "New" })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
      const updated = await tasks.update(task.id, {
        title: "Design the menu page",
        textVersion: 1,
      });
      expect(updated).toMatchObject({ title: "Design the menu page", textVersion: 2 });
      await expect(tasks.update(task.id, { title: "Stale", textVersion: 1 })).rejects.toSatisfy(
        failsWith("version_conflict"),
      );
    });

    it("changes other fields without a textVersion", async () => {
      const { create, tasks } = await withProject();
      const task = await create("Design the home page");
      const updated = await tasks.update(task.id, { priority: 3, dueDate: "2026-10-20" });
      expect(updated).toMatchObject({ priority: 3, dueDate: "2026-10-20", textVersion: 1 });
      expect(await tasks.update(task.id, { dueDate: null })).toMatchObject({ dueDate: null });
    });

    it("records changed fields, and only description lengths", async () => {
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
      expect((await tasks.setLabels(task.id, [])).labels).toEqual([]);
    });

    it("counts a label's live tasks, and a deleted label leaves its tasks", async () => {
      const { create, tasks, labels } = await withProject();
      const design = await labels.create({ name: "Design" });
      const kept = await create("Kept", { labelIds: [design.id] });
      const gone = await create("Gone", { labelIds: [design.id] });
      await tasks.remove(gone.id);
      expect((await labels.list({ includeCounts: true }))[0]?.taskCount).toBe(1);
      await labels.remove(design.id);
      expect((await tasks.get(kept.id)).labels).toEqual([]);
    });

    it("moves the task to the end of the new column when its status changes", async () => {
      const { create, tasks, status } = await withProject();
      const existing = await create("Already in progress", { statusId: status.inProgress });
      const task = await create("Design the home page");
      const moved = await tasks.update(task.id, { statusId: status.inProgress, priority: 1 });
      expect(moved).toMatchObject({ statusId: status.inProgress, priority: 1 });
      expect(compareKeys(existing.position, moved.position)).toBeLessThan(0);
    });

    it("changes nothing when part of the update is rejected", async () => {
      const { create, tasks, status } = await withProject();
      const task = await create("Design the home page");
      await expect(
        tasks.update(task.id, { statusId: status.done, title: "New", textVersion: 7 }),
      ).rejects.toSatisfy(failsWith("version_conflict"));
      expect((await tasks.get(task.id)).statusId).toBe(status.backlog);
      await expect(tasks.update(task.id, { priority: 4, labelIds: [OTHER] })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
      expect((await tasks.get(task.id)).priority).toBe(0);
    });
  });

  describe(`${implementation}: moving tasks`, () => {
    it("places a task between its neighbours", async () => {
      const { create, tasks, project, status } = await withProject();
      const a = await create("A", { statusId: status.todo });
      const b = await create("B", { statusId: status.todo });
      const c = await create("C");
      await tasks.move(c.id, { statusId: status.todo, afterId: a.id, beforeId: b.id });
      const column = await tasks.list({ projectId: project.id, statusId: status.todo });
      expect(column.data.map((t) => t.title)).toEqual(["A", "C", "B"]);
    });

    it("sets completedAt entering done, keeps it within done, and clears it leaving", async () => {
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

    it("records moves between statuses with their names", async () => {
      const { create, tasks, status } = await withProject();
      const task = await create("Send the invoice");
      await tasks.move(task.id, { statusId: status.inProgress });
      const [latest] = await tasks.activity(task.id);
      expect(latest?.payload).toEqual({
        type: "task.moved",
        fromStatus: { id: status.backlog, name: "Backlog" },
        toStatus: { id: status.inProgress, name: "In progress" },
      });
      // Reordering within a column is not a status change, so it is not in the history.
      await tasks.move(task.id, { statusId: status.inProgress });
      expect(await tasks.activity(task.id)).toHaveLength(2);
    });

    it("refuses a status of another project", async () => {
      const { create, tasks, projects } = await withProject();
      const task = await create("Send the invoice");
      await projects.create({ name: "Shop", key: "SHOP" });
      const foreign = (await projects.get("SHOP")).statuses[0];
      await expect(tasks.move(task.id, { statusId: foreign?.id ?? OTHER })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
    });
  });

  describe(`${implementation}: deleting tasks`, () => {
    it("removes the task and its subtasks and never reuses the number", async () => {
      const { create, tasks, project } = await withProject();
      const parent = await create("Design the home page");
      const child = await create("Hero section", { parentId: parent.id });
      await tasks.remove(parent.id);
      await expect(tasks.get(child.id)).rejects.toSatisfy(failsWith("not_found"));
      await expect(tasks.remove(parent.id)).rejects.toSatisfy(failsWith("not_found"));
      expect((await tasks.list({ projectId: project.id })).data).toEqual([]);
      expect((await create("Next")).key).toBe("WEB-3");
    });

    it("brings back a deleted task and the subtasks deleted with it, and says so in its history", async () => {
      const { create, tasks, clock } = await withProject();
      const parent = await create("Launch");
      const kept = await create("Write copy", { parentId: parent.id });
      const dropped = await create("Old idea", { parentId: parent.id });
      await tasks.remove(dropped.id); // deleted on its own earlier: stays deleted
      clock.advance(1000);
      await tasks.remove(parent.id);
      clock.advance(1000);
      expect(await tasks.restore(parent.id)).toMatchObject({ key: parent.key, title: "Launch" });
      await expect(tasks.get(kept.id)).resolves.toMatchObject({ title: "Write copy" });
      await expect(tasks.get(dropped.id)).rejects.toSatisfy(failsWith("not_found"));
      expect((await tasks.activity(parent.id)).slice(0, 2).map((e) => e.payload.type)).toEqual([
        "task.restored",
        "task.deleted",
      ]);
    });

    it("leaves a task that was never deleted as it is", async () => {
      const { create, tasks } = await withProject();
      const task = await create("Launch");
      await expect(tasks.restore(task.id)).resolves.toMatchObject({ title: "Launch" });
      expect((await tasks.activity(task.id)).map((e) => e.payload.type)).toEqual(["task.created"]);
      await expect(tasks.restore(OTHER)).rejects.toSatisfy(failsWith("not_found"));
    });
  });

  describe(`${implementation}: filters, sorting and pages`, () => {
    async function withTasks() {
      const subject = await withProject();
      const { project, status, clock, me, labels, create } = subject;
      const design = await labels.create({ name: "Design" });
      const today = localIsoDate(clock.now());

      await create("Overdue invoice", { dueDate: addDays(today, -2), priority: 4 });
      await create("Overdue but done", { dueDate: addDays(today, -1), statusId: status.done });
      await create("Call the client", { dueDate: today, assigneeId: me });
      await create("Next week", { dueDate: addDays(today, 6), labelIds: [design.id], priority: 2 });
      await create("Later", {
        dueDate: addDays(today, 7),
        description: "Photos of the cake range",
      });
      const parent = await create("No due date", { statusId: status.backlog });
      await create("A subtask", { parentId: parent.id, dueDate: today });

      const titles = async (filter: Omit<TaskFilter, "projectId">) =>
        (await subject.tasks.list({ projectId: project.id, ...filter })).data.map((t) => t.title);
      return { ...subject, design, parent, titles };
    }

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
      expect(await titles({ q: "100%" })).toEqual([]);
    });

    it("S48-01 finds a task by its key or number as well as by its words", async () => {
      const { titles, create } = await withTasks();
      const numbered = await create("Numbered for search");
      const key = `WEB-${numbered.number}`;
      expect(await titles({ q: key })).toEqual(["Numbered for search"]);
      expect(await titles({ q: key.toLowerCase() })).toEqual(["Numbered for search"]);
      expect(await titles({ q: String(numbered.number) })).toContain("Numbered for search");
      // Another project's key, or a number no task has, finds nothing.
      expect(await titles({ q: `ABC-${numbered.number}` })).toEqual([]);
      expect(await titles({ q: "WEB-9999" })).toEqual([]);
    });

    it("filters by one status, or several", async () => {
      const { titles, status } = await withTasks();
      expect(await titles({ statusId: status.done })).toEqual(["Overdue but done"]);
      expect(await titles({ statusIds: [status.done, status.todo] })).toEqual(["Overdue but done"]);
      expect(await titles({ statusIds: [] })).toHaveLength(6);
    });

    it("sorts by due date with undated tasks last, in both directions", async () => {
      const { titles } = await withTasks();
      const ascending = await titles({ sort: "due" });
      expect(ascending.at(0)).toBe("Overdue invoice");
      expect(ascending.at(-1)).toBe("No due date");
      const descending = await titles({ sort: "due", dir: "desc" });
      expect(descending.at(0)).toBe("Later");
      expect(descending.at(-1)).toBe("No due date");
    });

    it("sorts by priority, highest first, and by creation and update time", async () => {
      const { titles, tasks, clock, project } = await withTasks();
      expect((await titles({ sort: "priority" })).slice(0, 2)).toEqual([
        "Overdue invoice",
        "Next week",
      ]);
      clock.advance(60_000);
      const first = (await tasks.list({ projectId: project.id, sort: "created", dir: "asc" }))
        .data[0];
      expect(first?.title).toBe("Overdue invoice");
      await tasks.update(first?.id ?? "", { priority: 1 });
      expect((await titles({ sort: "updated" }))[0]).toBe("Overdue invoice");
    });

    it("keeps board order between tasks with the same due date", async () => {
      const { create, tasks, project } = await withProject();
      for (const title of ["First", "Second", "Third"]) {
        await create(title, { dueDate: "2026-11-01" });
      }
      const ascending = await tasks.list({ projectId: project.id, sort: "due" });
      expect(ascending.data.map((t) => t.title)).toEqual(["First", "Second", "Third"]);
      const descending = await tasks.list({ projectId: project.id, sort: "due", dir: "desc" });
      expect(descending.data.map((t) => t.title)).toEqual(["First", "Second", "Third"]);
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
      await expect(
        tasks.list({ projectId: project.id }, { cursor: "not a cursor" }),
      ).rejects.toSatisfy(failsWith("bad_request"));
    });

    it("says not found for a project that is not there", async () => {
      const { tasks } = await withProject();
      await expect(tasks.list({ projectId: OTHER })).rejects.toSatisfy(failsWith("not_found"));
    });
  });

  describe(`${implementation}: counting and the board`, () => {
    async function counted() {
      const subject = await withProject();
      const { status, create } = subject;
      const add = (title: string, statusId: string, priority: 0 | 1 | 2 | 3 | 4) =>
        create(title, { statusId, priority });
      await add("Logo", status.backlog, 3);
      await add("Menu", status.backlog, 0);
      await add("Domain", status.todo, 3);
      await add("Invoice for logo", status.todo, 4);
      return subject;
    }

    it("counts per status and per priority, leaving out empty groups", async () => {
      const { tasks, project, status } = await counted();
      expect(await tasks.counts({ projectId: project.id }, "status")).toEqual({
        [status.backlog]: 2,
        [status.todo]: 2,
      });
      expect(await tasks.counts({ projectId: project.id }, "priority")).toEqual({
        "0": 1,
        "3": 2,
        "4": 1,
      });
    });

    it("counts under the same filters as the list", async () => {
      const { tasks, project, status } = await counted();
      expect(await tasks.counts({ projectId: project.id, q: "logo" }, "priority")).toEqual({
        "3": 1,
        "4": 1,
      });
      expect(
        await tasks.counts({ projectId: project.id, statusIds: [status.backlog] }, "priority"),
      ).toEqual({ "0": 1, "3": 1 });
    });

    it("returns every status column with its count and first tasks", async () => {
      const { projects, project, create, status } = await withProject();
      for (const title of ["A", "B", "C", "D", "E"]) await create(title);
      await create("F", { statusId: status.done });
      const board = await projects.board(project.id, {}, 2);
      expect(board.columns.map((c) => c.count)).toEqual([5, 0, 0, 1]);
      const [backlog] = board.columns;
      expect(backlog?.tasks.map((t) => t.title)).toEqual(["A", "B"]);
      expect(backlog?.nextCursor).toBe("2");
      expect(board.columns[3]?.nextCursor).toBeNull();
    });

    it("applies filters to every column, and counts the project's task totals", async () => {
      const { projects, project, create, status } = await withProject();
      await create("Overdue", { dueDate: "2000-01-01" });
      await create("Fine", { statusId: status.done });
      const board = await projects.board(project.id, { due: "overdue" });
      expect(board.columns.map((c) => c.count)).toEqual([1, 0, 0, 0]);
      expect((await projects.list({ includeCounts: true })).data[0]).toMatchObject({
        taskCount: 2,
        openTaskCount: 1,
      });
    });
  });

  describe(`${implementation}: upcoming across projects`, () => {
    const TODAY = "2026-11-04";

    it("S50-01 lists open tasks due by the last day, overdue first, from active projects", async () => {
      const { tasks, projects, create, status } = await withProject();
      const other = await projects.create({ name: "Bakery", key: "BAK" });
      const archived = await projects.create({ name: "Old client", key: "OLD" });
      const late = await create("Overdue invoice", { dueDate: "2026-11-01" });
      await create("Due today", { dueDate: TODAY });
      await tasks.create({ projectId: other.id, title: "Bakery today", dueDate: TODAY });
      const sub = await create("Subtask in a week", { dueDate: "2026-11-11", parentId: late.id });
      await create("Too far", { dueDate: "2026-11-12" });
      await create("No date");
      const done = await create("Done already", { dueDate: "2026-11-02" });
      await tasks.move(done.id, { statusId: status.done });
      const gone = await create("Deleted", { dueDate: "2026-11-02" });
      await tasks.remove(gone.id);
      await tasks.create({ projectId: archived.id, title: "Archived", dueDate: TODAY });
      await projects.setArchived(archived.id, true);

      const upcoming = await tasks.upcoming({ today: TODAY, days: 7 });
      expect(upcoming.map((task) => task.title)).toEqual([
        "Overdue invoice",
        "Bakery today",
        "Due today",
        "Subtask in a week",
      ]);
      expect(upcoming.find((task) => task.id === sub.id)?.key).toMatch(/^WEB-\d+$/);
      expect((await tasks.upcoming({ today: TODAY, days: 0 })).map((t) => t.title)).toEqual([
        "Overdue invoice",
        "Bakery today",
        "Due today",
      ]);
    });

    it("S50-02 refuses a day that is not a date and a range outside 0 to 30 days", async () => {
      const { tasks } = await withProject();
      for (const query of [
        { today: "tomorrow", days: 7 },
        { today: TODAY, days: -1 },
        { today: TODAY, days: 31 },
        { today: TODAY, days: 1.5 },
      ]) {
        await expect(tasks.upcoming(query)).rejects.toSatisfy(failsWith("validation_failed"));
      }
    });
  });

  describe(`${implementation}: repeating tasks`, () => {
    it("S53-02 creates and edits a repeat, and refuses an unknown one", async () => {
      const { tasks, create } = await withProject();
      const task = await create("Send the invoice", { repeat: "monthly" });
      expect(task.repeat).toBe("monthly");
      expect((await tasks.update(task.id, { repeat: "weekly" })).repeat).toBe("weekly");
      expect((await tasks.update(task.id, { repeat: null })).repeat).toBeNull();
      expect((await create("Plain")).repeat).toBeNull();
      await expect(create("Odd", { repeat: "hourly" })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
      const history = await tasks.activity(task.id);
      expect(history.some((entry) => entry.payload.type === "task.updated")).toBe(true);
    });

    it("S53-03 completing a repeating task adds the next one and hands the repeat over", async () => {
      const { tasks, labels, create, status, project } = await withProject();
      const label = await labels.create({ name: "Billing" });
      const task = await create("Send the invoice", {
        repeat: "monthly",
        dueDate: "2026-01-31",
        priority: 3,
        description: "To Asha",
        labelIds: [label.id],
        statusId: status.inProgress,
      });
      await tasks.move(task.id, { statusId: status.done });

      const done = await tasks.get(task.id);
      expect(done.repeat).toBeNull();
      expect(done.completedAt).not.toBeNull();
      const { data: open } = await tasks.list({ projectId: project.id, statusId: status.backlog });
      const next = open.find((t) => t.title === "Send the invoice");
      expect(next).toMatchObject({
        description: "To Asha",
        priority: 3,
        dueDate: "2026-02-28",
        repeat: "monthly",
        completedAt: null,
      });
      expect(next?.labels.map((l) => l.id)).toEqual([label.id]);
      expect(next?.number).toBeGreaterThan(task.number);
      const repeated = (await tasks.activity(task.id)).find(
        (entry) => entry.payload.type === "task.repeated",
      );
      expect(repeated?.payload).toEqual({
        type: "task.repeated",
        next: { id: next?.id, key: next?.key, dueDate: "2026-02-28" },
      });

      // Reopening and completing again adds nothing more.
      await tasks.move(task.id, { statusId: status.todo });
      await tasks.move(task.id, { statusId: status.done });
      const { data: all } = await tasks.list({ projectId: project.id });
      expect(all.filter((t) => t.title === "Send the invoice")).toHaveLength(2);
    });

    it("S53-07 the next one brings the live subtasks, open, with their dates moved on", async () => {
      const { tasks, labels, create, status, project } = await withProject();
      const label = await labels.create({ name: "Paperwork" });
      const filing = await create("Quarterly filing", { repeat: "monthly", dueDate: "2026-11-30" });
      const sub = (title: string, extra: Record<string, unknown> = {}) =>
        create(title, { parentId: filing.id, ...extra });
      const collect = await sub("Collect the bills", {
        dueDate: "2026-11-20",
        labelIds: [label.id],
      });
      await tasks.move(collect.id, { statusId: status.done });
      await sub("File the return");
      const dropped = await sub("Old step");
      await tasks.remove(dropped.id);

      await tasks.move(filing.id, { statusId: status.done });
      const { data: open } = await tasks.list({ projectId: project.id, statusId: status.backlog });
      const next = open.find((t) => t.title === "Quarterly filing" && t.id !== filing.id);
      expect(next).toMatchObject({ dueDate: "2026-12-30", repeat: "monthly" });
      const { data: subtasks } = await tasks.list({ projectId: project.id, parentId: next?.id });
      expect(
        subtasks.map((t) => ({
          title: t.title,
          dueDate: t.dueDate,
          repeat: t.repeat,
          done: t.completedAt !== null,
          labels: t.labels.map((l) => l.id),
        })),
      ).toEqual([
        // In the original's board order: the open subtask, then the done one.
        { title: "File the return", dueDate: null, repeat: null, done: false, labels: [] },
        {
          title: "Collect the bills",
          dueDate: "2026-12-20",
          repeat: null,
          done: false,
          labels: [label.id],
        },
      ]);
    });

    it("S53-04 adds nothing for moves between open statuses or a done task moving", async () => {
      const subject = await withProject();
      const { tasks, projects, create, status, project } = subject;
      const task = await create("Weekly report", { repeat: "weekly", dueDate: "2026-11-06" });
      await tasks.move(task.id, { statusId: status.inProgress });
      await tasks.update(task.id, { statusId: status.todo });
      const { data: all } = await tasks.list({ projectId: project.id });
      expect(all.filter((t) => t.title === "Weekly report")).toHaveLength(1);
      expect((await tasks.get(task.id)).repeat).toBe("weekly");

      // A status turning into a done one completes its tasks at once, without repeating them.
      const { statuses } = await projects.get(project.id);
      const todo = statuses.find((s) => s.id === status.todo);
      await subject.statuses.update(status.todo, { category: "done", version: todo?.version ?? 1 });
      expect((await tasks.get(task.id)).completedAt).not.toBeNull();
      const { data: after } = await tasks.list({ projectId: project.id });
      expect(after.filter((t) => t.title === "Weekly report")).toHaveLength(1);
    });
  });
}
