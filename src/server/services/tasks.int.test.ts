import { afterAll, describe, expect, it } from "vitest";

import { DEMO_USER_ID } from "@/client/local/local-data";
import { testClock } from "@/client/local/testing";
import { t } from "@/lib/i18n";
import { isAppError } from "@/shared/errors";
import { newId } from "@/shared/ids";

import { addWorkspace, testPool } from "../data/testing/database";

import type { ServiceContext } from "./context";
import { createProject, getProject } from "./project.service";
import {
  createTask,
  getTask,
  getTaskByKey,
  listTasks,
  moveTask,
  removeTask,
  updateTask,
} from "./task.service";

/**
 * What the shared conformance suite cannot reach: moves and creates at the same time, positions
 * that ran out, and workspace separation (docs/TEST-PLAN.md S23-02 to S23-06).
 */

const pool = testPool(16);
afterAll(() => pool.end());

async function workspace() {
  const clock = testClock();
  const ctx: ServiceContext = {
    pool,
    workspaceId: await addWorkspace(pool),
    now: clock.now,
    newId,
    translate: t,
    actorId: DEMO_USER_ID,
  };
  await createProject(ctx, { name: "Website", key: "WEB" });
  const { id: projectId, statuses } = await getProject(ctx, "WEB");
  const [backlog, todo] = statuses;
  if (!backlog || !todo) throw new Error("default statuses missing");
  return { ctx, projectId, backlog, todo };
}

describe("S23-02 moves at the same time", () => {
  it("give every task moved into one column its own position, and keep them in order", async () => {
    const { ctx, projectId, backlog, todo } = await workspace();
    const tasks = await Promise.all(
      Array.from({ length: 12 }, (_, n) => createTask(ctx, { projectId, title: `Task ${n}` })),
    );
    await Promise.all(tasks.map((task) => moveTask(ctx, task.id, { statusId: todo.id })));
    const column = await listTasks(ctx, { projectId, statusId: todo.id });
    expect(column.data).toHaveLength(12);
    expect(new Set(column.data.map((task) => task.position)).size).toBe(12);
    expect((await listTasks(ctx, { projectId, statusId: backlog.id })).data).toHaveLength(0);
  });

  it("never deadlock when tasks cross between two columns in opposite directions", async () => {
    const { ctx, projectId, backlog, todo } = await workspace();
    const down = await Promise.all(
      Array.from({ length: 6 }, (_, n) =>
        createTask(ctx, { projectId, title: `Down ${n}`, statusId: backlog.id }),
      ),
    );
    const up = await Promise.all(
      Array.from({ length: 6 }, (_, n) =>
        createTask(ctx, { projectId, title: `Up ${n}`, statusId: todo.id }),
      ),
    );
    const results = await Promise.allSettled([
      ...down.map((task) => moveTask(ctx, task.id, { statusId: todo.id })),
      ...up.map((task) => moveTask(ctx, task.id, { statusId: backlog.id })),
    ]);
    expect(results.filter((r) => r.status === "rejected")).toEqual([]);
    expect((await listTasks(ctx, { projectId, statusId: todo.id })).data).toHaveLength(6);
    expect((await listTasks(ctx, { projectId, statusId: backlog.id })).data).toHaveLength(6);
  });
});

describe("S23-03 creates at the same time", () => {
  it("give every task its own number, without gaps", async () => {
    const { ctx, projectId } = await workspace();
    const created = await Promise.all(
      Array.from({ length: 20 }, (_, n) => createTask(ctx, { projectId, title: `Task ${n}` })),
    );
    expect(created.map((task) => task.number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, n) => n + 1),
    );
    expect(new Set(created.map((task) => task.position)).size).toBe(20);
  });
});

describe("S23-04 positions that ran out", () => {
  it("renumbers a column whose neighbours share a key, keeping the order", async () => {
    const { ctx, projectId, backlog, todo } = await workspace();
    const a = await createTask(ctx, { projectId, title: "A" });
    const b = await createTask(ctx, { projectId, title: "B" });
    const c = await createTask(ctx, { projectId, title: "C", statusId: todo.id });
    await pool.query("update task set position = $1 where id = $2", [a.position, b.id]);
    await moveTask(ctx, c.id, { statusId: backlog.id, afterId: a.id, beforeId: b.id });
    const column = await listTasks(ctx, { projectId, statusId: backlog.id });
    expect(column.data.map((task) => task.title)).toEqual(["A", "C", "B"]);
    expect(new Set(column.data.map((task) => task.position)).size).toBe(3);
  });
});

describe("S23-05 two edits of one task at once", () => {
  it("applies one title edit and refuses the other, never merging them", async () => {
    const { ctx, projectId } = await workspace();
    const task = await createTask(ctx, { projectId, title: "Original" });
    const results = await Promise.allSettled([
      updateTask(ctx, task.id, { title: "First", textVersion: 1 }),
      updateTask(ctx, task.id, { title: "Second", textVersion: 1 }),
    ]);
    const done = results.filter((r) => r.status === "fulfilled");
    expect(done).toHaveLength(1);
    const refused = results.find((r) => r.status === "rejected");
    expect(
      isAppError(refused?.status === "rejected" ? refused.reason : null, "version_conflict"),
    ).toBe(true);
    const stored = await getTask(ctx, task.id);
    expect(stored.textVersion).toBe(2);
    expect(["First", "Second"]).toContain(stored.title);
  });

  it("applies edits of different fields at the same time", async () => {
    const { ctx, projectId } = await workspace();
    const task = await createTask(ctx, { projectId, title: "Original" });
    await Promise.all([
      updateTask(ctx, task.id, { priority: 3 }),
      updateTask(ctx, task.id, { dueDate: "2026-12-01" }),
    ]);
    expect(await getTask(ctx, task.id)).toMatchObject({ priority: 3, dueDate: "2026-12-01" });
  });
});

describe("S23-06 workspaces are invisible to each other", () => {
  it("never shows or changes one workspace's tasks from another, by id, key or list", async () => {
    const mine = await workspace();
    const other = await workspace();
    const task = await createTask(mine.ctx, { projectId: mine.projectId, title: "Secret plan" });
    const missing = (promise: Promise<unknown>) =>
      expect(promise).rejects.toSatisfy((error) => isAppError(error, "not_found"));

    await missing(getTask(other.ctx, task.id));
    await missing(getTaskByKey(other.ctx, "WEB-1"));
    await missing(updateTask(other.ctx, task.id, { priority: 4 }));
    await missing(moveTask(other.ctx, task.id, { statusId: other.todo.id }));
    await missing(removeTask(other.ctx, task.id));
    await missing(listTasks(other.ctx, { projectId: mine.projectId }));
    // The other workspace's own WEB project is empty, and its tasks start at 1.
    expect((await listTasks(other.ctx, { projectId: other.projectId })).data).toEqual([]);
    expect((await createTask(other.ctx, { projectId: other.projectId, title: "Mine" })).key).toBe(
      "WEB-1",
    );
    expect(await getTask(mine.ctx, task.id)).toMatchObject({ title: "Secret plan", priority: 0 });
  });

  it("refuses a status or label of another workspace", async () => {
    const mine = await workspace();
    const other = await workspace();
    await expect(
      createTask(mine.ctx, { projectId: mine.projectId, title: "Task", statusId: other.todo.id }),
    ).rejects.toSatisfy((error) => isAppError(error, "validation_failed"));
  });
});
