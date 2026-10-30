import { afterAll, describe, expect, it } from "vitest";

import { testClock } from "@/client/local/testing";
import { t } from "@/lib/i18n";
import { isAppError } from "@/shared/errors";
import { newId } from "@/shared/ids";

import { addTask, addWorkspace, testPool } from "../data/testing/database";

import type { ServiceContext } from "./context";
import { createLabel, listLabels } from "./label.service";
import { createProject, getProject, listProjects } from "./project.service";
import { createStatus, deleteStatus, updateStatus } from "./status.service";

/**
 * What the shared conformance suite cannot reach: tasks inside status changes, limits under
 * concurrency, and workspace separation (docs/TEST-PLAN.md S22-02 to S22-07).
 */

const pool = testPool(12);
afterAll(() => pool.end());

async function workspace() {
  const clock = testClock();
  const ctx: ServiceContext = {
    pool,
    workspaceId: await addWorkspace(pool),
    now: clock.now,
    newId,
    translate: t,
    actorId: null,
  };
  return { ctx, clock };
}

async function website(ctx: ServiceContext) {
  const project = await createProject(ctx, { name: "Website", key: "WEB" });
  const { statuses } = await getProject(ctx, "WEB");
  const [backlog, todo, doing, done] = statuses;
  if (!backlog || !todo || !doing || !done) throw new Error("default statuses missing");
  const ids = (status: { id: string }) => ({
    workspaceId: ctx.workspaceId,
    projectId: project.id,
    statusId: status.id,
  });
  return { project, backlog, todo, doing, done, ids };
}

const taskRow = async (id: string) =>
  (
    await pool.query(
      "select status_id, position, completed_at, updated_at, deleted_at from task where id = $1",
      [id],
    )
  ).rows[0];

describe("S22-02 deleting a status moves its tasks", () => {
  it("moves live and deleted tasks in order, completes them in a done status, and records why", async () => {
    const { ctx, clock } = await workspace();
    const { backlog, todo, done, ids } = await website(ctx);
    const existing = await addTask(pool, ids(done), 1, "Already done");
    await pool.query("update task set completed_at = $2 where id = $1", [
      existing,
      "2026-10-01T10:00:00.000Z",
    ]);
    const first = await addTask(pool, ids(backlog), 2, "First");
    const second = await addTask(pool, ids(backlog), 3, "Second");
    const gone = await addTask(pool, ids(backlog), 4, "Deleted");
    await pool.query("update task set deleted_at = $2, updated_at = $2 where id = $1", [
      gone,
      "2026-10-02T10:00:00.000Z",
    ]);
    clock.advance(60_000);

    await deleteStatus(ctx, backlog.id, { moveTasksTo: done.id });

    const rows = await Promise.all([existing, first, second, gone].map(taskRow));
    expect(rows.every((row) => row.status_id === done.id)).toBe(true);
    // Placed after the task already there, in their old order.
    const positions = rows.map((row) => String(row.position));
    expect(positions[0]! < positions[1]!).toBe(true);
    expect(positions[1]! < positions[2]!).toBe(true);
    expect(positions[2]! < positions[3]!).toBe(true);
    // Moving into a done status completes them; one already complete keeps its time.
    expect(rows[0].completed_at.toISOString()).toBe("2026-10-01T10:00:00.000Z");
    expect(rows[1].completed_at.toISOString()).toBe(clock.now().toISOString());
    expect(rows[1].updated_at.toISOString()).toBe(clock.now().toISOString());
    // A deleted task moves too (it still points at the status), but its updated time stays.
    expect(rows[3].updated_at.toISOString()).toBe("2026-10-02T10:00:00.000Z");

    const history = await pool.query(
      "select task_id, payload from activity where workspace_id = $1 order by task_id",
      [ctx.workspaceId],
    );
    expect(history.rows.map((row) => row.task_id).sort()).toEqual([first, second].sort());
    expect(history.rows[0].payload).toMatchObject({
      type: "task.moved",
      fromStatus: { name: "Backlog" },
      toStatus: { name: "Done" },
      reason: "status_deleted",
    });
    expect((await getProject(ctx, "WEB")).statuses.map((s) => s.name)).toEqual([
      "To do",
      "In progress",
      "Done",
    ]);
    expect(todo.name).toBe("To do");
  });

  it("reopens tasks moved from a done status into one that is not done", async () => {
    const { ctx } = await workspace();
    const { todo, done, ids } = await website(ctx);
    const task = await addTask(pool, ids(done), 1);
    await pool.query("update task set completed_at = now() where id = $1", [task]);
    await deleteStatus(ctx, done.id, { moveTasksTo: todo.id });
    expect((await taskRow(task)).completed_at).toBeNull();
  });
});

describe("S22-03 changing a category follows through to tasks", () => {
  it("sets completion for a status becoming done, and clears it when it stops being done", async () => {
    const { ctx, clock } = await workspace();
    const { doing, done, ids } = await website(ctx);
    const task = await addTask(pool, ids(doing), 1);
    const kept = await addTask(pool, ids(done), 2);
    await pool.query("update task set completed_at = $2 where id = $1", [
      kept,
      "2026-10-01T10:00:00.000Z",
    ]);
    clock.advance(1000);

    await updateStatus(ctx, doing.id, { category: "done", version: 1 });
    expect((await taskRow(task)).completed_at.toISOString()).toBe(clock.now().toISOString());

    // Renaming a done status leaves its tasks' completion times alone.
    await updateStatus(ctx, done.id, { name: "Finished", version: 1 });
    expect((await taskRow(kept)).completed_at.toISOString()).toBe("2026-10-01T10:00:00.000Z");

    await updateStatus(ctx, doing.id, { category: "active", version: 2 });
    expect((await taskRow(task)).completed_at).toBeNull();
  });
});

describe("S22-04 a status with too many tasks is not deleted", () => {
  it("refuses more than 1,000 live tasks and moves nothing", async () => {
    const { ctx } = await workspace();
    const { backlog, todo, ids } = await website(ctx);
    const { workspaceId, projectId, statusId } = ids(backlog);
    await pool.query(
      `insert into task (id, workspace_id, project_id, number, title, status_id, position)
       select gen_random_uuid(), $1, $2, n, 'Task ' || n, $3, 'a' || lpad(n::text, 6, '0')
       from generate_series(1, 1001) as n`,
      [workspaceId, projectId, statusId],
    );
    await expect(deleteStatus(ctx, backlog.id, { moveTasksTo: todo.id })).rejects.toSatisfy(
      (error) => isAppError(error, "too_many_tasks"),
    );
    const { rows } = await pool.query(
      "select count(*)::int as n from task where workspace_id = $1 and status_id = $2",
      [workspaceId, statusId],
    );
    expect(rows[0].n).toBe(1001);
    expect((await getProject(ctx, "WEB")).statuses).toHaveLength(4);
  });
});

describe("S22-05 and S22-06 requests at the same time", () => {
  it("never pass the 20-status limit, and give every status its own position", async () => {
    const { ctx } = await workspace();
    const { project } = await website(ctx);
    const results = await Promise.allSettled(
      Array.from({ length: 24 }, (_, n) =>
        createStatus(ctx, project.id, { name: `Step ${n}`, category: "todo" }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(16);
    for (const result of results) {
      if (result.status === "rejected") {
        expect(isAppError(result.reason, "validation_failed")).toBe(true);
      }
    }
    const { statuses } = await getProject(ctx, "WEB");
    expect(statuses).toHaveLength(20);
    expect(new Set(statuses.map((s) => s.position)).size).toBe(20);
  });

  it("give projects created from one name different keys", async () => {
    const { ctx } = await workspace();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => createProject(ctx, { name: "Invoices" })),
    );
    expect(new Set(results.map((p) => p.key)).size).toBe(6);
    expect((await listProjects(ctx)).map((p) => p.key).sort()).toEqual(
      results.map((p) => p.key).sort(),
    );
  });

  it("let exactly one of several requests for the same chosen key succeed", async () => {
    const { ctx } = await workspace();
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => createProject(ctx, { name: "Shop", key: "SHOP" })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const result of results) {
      if (result.status === "rejected") expect(isAppError(result.reason, "key_taken")).toBe(true);
    }
  });
});

describe("S22-07 workspaces are invisible to each other", () => {
  it("never shows one workspace's projects, statuses or labels to another, by id or key", async () => {
    const a = (await workspace()).ctx;
    const b = (await workspace()).ctx;
    const project = await createProject(a, { name: "Secret", key: "SEC" });
    await createLabel(a, { name: "Hidden" });
    const status = (await getProject(a, "SEC")).statuses[0];
    if (!status) throw new Error("no status");

    expect(await listProjects(b)).toEqual([]);
    expect(await listLabels(b)).toEqual([]);
    for (const idOrKey of [project.id, "SEC"]) {
      await expect(getProject(b, idOrKey)).rejects.toSatisfy((error) =>
        isAppError(error, "not_found"),
      );
    }
    await expect(
      createStatus(b, project.id, { name: "Sneaky", category: "todo" }),
    ).rejects.toSatisfy((error) => isAppError(error, "not_found"));
    await expect(updateStatus(b, status.id, { name: "Sneaky", version: 1 })).rejects.toSatisfy(
      (error) => isAppError(error, "not_found"),
    );
    await expect(deleteStatus(b, status.id, { moveTasksTo: status.id })).rejects.toSatisfy(
      (error) => isAppError(error, "not_found"),
    );
    // The same key is free in the other workspace.
    await expect(createProject(b, { name: "Mine", key: "SEC" })).resolves.toMatchObject({
      key: "SEC",
    });
  });
});
