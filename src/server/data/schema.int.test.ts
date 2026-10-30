import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { withWorkspaceTx } from "./tx";
import { addProject, addTask, addWorkspace, testPool } from "./testing/database";

/** What the schema refuses and cascades (docs/TEST-PLAN.md S21-04 to S21-07). */

const pool = testPool();
afterAll(() => pool.end());

/** The Postgres error code of a rejected query: 23505 unique, 23503 foreign key, 23514 check. */
const code = (promise: Promise<unknown>) =>
  promise.then(
    () => "ok",
    (error: { code?: string }) => error.code ?? "error",
  );

const UNIQUE = "23505";
const FOREIGN_KEY = "23503";
const CHECK = "23514";

async function workspaceWithProject(key = "WEB") {
  const workspaceId = await addWorkspace(pool);
  const { projectId, statusId } = await addProject(pool, workspaceId, key);
  return { workspaceId, projectId, statusId };
}

describe("S21-04 the schema refuses what the design forbids", () => {
  it("a task cannot point at another project's status", async () => {
    const mine = await workspaceWithProject("AAA");
    const other = await addProject(pool, mine.workspaceId, "BBB");
    const insert = pool.query(
      `insert into task (id, workspace_id, project_id, number, title, status_id, position)
       values ($1, $2, $3, 1, 'Wrong status', $4, 'a0')`,
      [randomUUID(), mine.workspaceId, mine.projectId, other.statusId],
    );
    expect(await code(insert)).toBe(FOREIGN_KEY);
  });

  it("a task number, project key, status name and label name are each used once per scope", async () => {
    const ids = await workspaceWithProject("UNQ");
    await addTask(pool, ids, 1);
    expect(await code(addTask(pool, ids, 1))).toBe(UNIQUE);

    expect(await code(addProject(pool, ids.workspaceId, "UNQ"))).toBe(UNIQUE);

    const duplicateStatus = pool.query(
      "insert into status (id, workspace_id, project_id, name, category, position) values ($1, $2, $3, 'To do', 'todo', 'b0')",
      [randomUUID(), ids.workspaceId, ids.projectId],
    );
    expect(await code(duplicateStatus)).toBe(UNIQUE);

    const addLabel = (name: string) =>
      pool.query("insert into label (id, workspace_id, name) values ($1, $2, $3)", [
        randomUUID(),
        ids.workspaceId,
        name,
      ]);
    await addLabel("Design");
    expect(await code(addLabel("design"))).toBe(UNIQUE);
    expect(await code(addLabel("DESIGN"))).toBe(UNIQUE);
  });

  it("values outside their limits are refused", async () => {
    const ids = await workspaceWithProject("CHK");
    await addTask(pool, ids, 1);
    expect(
      await code(
        pool.query("update task set priority = 5 where workspace_id = $1", [ids.workspaceId]),
      ),
    ).toBe(CHECK);
    for (const key of ["a1", "W", "TOOLONGKEY1", "W-B", "1AB"]) {
      expect(await code(addProject(pool, ids.workspaceId, key)), key).toBe(CHECK);
    }
    const emptyTitle = pool.query("update task set title = '' where workspace_id = $1", [
      ids.workspaceId,
    ]);
    expect(await code(emptyTitle)).toBe(CHECK);
    const badCategory = pool.query("update status set category = 'later' where workspace_id = $1", [
      ids.workspaceId,
    ]);
    expect(await code(badCategory)).toBe(CHECK);
  });

  it("a task cannot be its own parent", async () => {
    const ids = await workspaceWithProject("PAR");
    const task = await addTask(pool, ids, 1);
    const self = pool.query("update task set parent_id = id where workspace_id = $1 and id = $2", [
      ids.workspaceId,
      task,
    ]);
    expect(await code(self)).toBe(CHECK);
  });
});

describe("S21-05 workspaces are separate", () => {
  it("allows the same names in another workspace, and a task cannot name another workspace's status", async () => {
    const a = await workspaceWithProject("SAME");
    const b = await workspaceWithProject("SAME");
    await addTask(pool, a, 1);
    await addTask(pool, b, 1);
    for (const workspaceId of [a.workspaceId, b.workspaceId]) {
      await pool.query("insert into label (id, workspace_id, name) values ($1, $2, 'Design')", [
        randomUUID(),
        workspaceId,
      ]);
    }
    const crossing = pool.query(
      `insert into task (id, workspace_id, project_id, number, title, status_id, position)
       values ($1, $2, $3, 2, 'Crossing', $4, 'a2')`,
      [randomUUID(), a.workspaceId, a.projectId, b.statusId],
    );
    expect(await code(crossing)).toBe(FOREIGN_KEY);
    const mixed = await pool.query(
      "select count(*)::int as n from task where workspace_id = $1 and project_id = $2",
      [a.workspaceId, b.projectId],
    );
    expect(mixed.rows[0].n).toBe(0);
  });
});

describe("S21-06 deleting cascades where it should, and is refused where it should", () => {
  it("deleting a project removes its statuses, tasks, task labels and activity", async () => {
    const ids = await workspaceWithProject("CAS");
    const task = await addTask(pool, ids, 1);
    const label = randomUUID();
    await pool.query("insert into label (id, workspace_id, name) values ($1, $2, 'Urgent')", [
      label,
      ids.workspaceId,
    ]);
    await pool.query(
      "insert into task_label (workspace_id, task_id, label_id) values ($1, $2, $3)",
      [ids.workspaceId, task, label],
    );
    await pool.query(
      "insert into activity (id, workspace_id, task_id, type) values ($1, $2, $3, 'task.created')",
      [randomUUID(), ids.workspaceId, task],
    );
    await pool.query("delete from project where workspace_id = $1 and id = $2", [
      ids.workspaceId,
      ids.projectId,
    ]);
    for (const table of ["status", "task", "task_label", "activity"]) {
      const { rows } = await pool.query(
        `select count(*)::int as n from ${table} where workspace_id = $1`,
        [ids.workspaceId],
      );
      expect(rows[0].n, table).toBe(0);
    }
    const labels = await pool.query(
      "select count(*)::int as n from label where workspace_id = $1",
      [ids.workspaceId],
    );
    expect(labels.rows[0].n).toBe(1);
  });

  it("deleting a label removes its task labels only", async () => {
    const ids = await workspaceWithProject("LAB");
    const task = await addTask(pool, ids, 1);
    const label = randomUUID();
    await pool.query("insert into label (id, workspace_id, name) values ($1, $2, 'Urgent')", [
      label,
      ids.workspaceId,
    ]);
    await pool.query(
      "insert into task_label (workspace_id, task_id, label_id) values ($1, $2, $3)",
      [ids.workspaceId, task, label],
    );
    await pool.query("delete from label where workspace_id = $1 and id = $2", [
      ids.workspaceId,
      label,
    ]);
    const links = await pool.query(
      "select count(*)::int as n from task_label where workspace_id = $1",
      [ids.workspaceId],
    );
    const tasks = await pool.query("select count(*)::int as n from task where workspace_id = $1", [
      ids.workspaceId,
    ]);
    expect([links.rows[0].n, tasks.rows[0].n]).toEqual([0, 1]);
  });

  it("a status with tasks cannot be deleted, deleted tasks included", async () => {
    const ids = await workspaceWithProject("STA");
    const task = await addTask(pool, ids, 1);
    const removeStatus = () =>
      pool.query("delete from status where workspace_id = $1 and id = $2", [
        ids.workspaceId,
        ids.statusId,
      ]);
    expect(await code(removeStatus())).toBe(FOREIGN_KEY);
    await pool.query("update task set deleted_at = now() where workspace_id = $1 and id = $2", [
      ids.workspaceId,
      task,
    ]);
    expect(await code(removeStatus())).toBe(FOREIGN_KEY);
    await pool.query("delete from task where workspace_id = $1 and id = $2", [
      ids.workspaceId,
      task,
    ]);
    expect(await code(removeStatus())).toBe("ok");
  });

  it("a subtask goes when its parent is removed for good", async () => {
    const ids = await workspaceWithProject("SUB");
    const parent = await addTask(pool, ids, 1);
    const child = await addTask(pool, ids, 2);
    await pool.query("update task set parent_id = $1 where workspace_id = $2 and id = $3", [
      parent,
      ids.workspaceId,
      child,
    ]);
    await pool.query("delete from task where workspace_id = $1 and id = $2", [
      ids.workspaceId,
      parent,
    ]);
    const { rows } = await pool.query(
      "select count(*)::int as n from task where workspace_id = $1",
      [ids.workspaceId],
    );
    expect(rows[0].n).toBe(0);
  });
});

describe("S21-07 a workspace transaction", () => {
  const setting = "select current_setting('app.workspace_id', true) as value";

  it("sets the workspace for that transaction only", async () => {
    const workspaceId = randomUUID();
    const inside = await withWorkspaceTx(
      pool,
      workspaceId,
      async (db) => (await db.query(setting)).rows[0].value,
    );
    expect(inside).toBe(workspaceId);
    // A connection reused afterwards carries nothing over (the only connection, to be sure).
    const single = testPool(1);
    try {
      await withWorkspaceTx(single, workspaceId, async () => undefined);
      const after = (await single.query(setting)).rows[0].value;
      expect(after === null || after === "").toBe(true);
    } finally {
      await single.end();
    }
  });

  it("rolls back everything when the work throws, and commits when it returns", async () => {
    const workspaceId = await addWorkspace(pool);
    const insert = (id: string, slug: string) =>
      `insert into workspace (id, name, slug) values ('${id}', 'Inner', '${slug}')`;
    const first = randomUUID();
    await expect(
      withWorkspaceTx(pool, workspaceId, async (db) => {
        await db.query(insert(first, "rolled-back-one"));
        throw new Error("the work failed");
      }),
    ).rejects.toThrow("the work failed");
    expect((await pool.query("select 1 from workspace where id = $1", [first])).rowCount).toBe(0);

    const second = randomUUID();
    await withWorkspaceTx(pool, workspaceId, async (db) => {
      await db.query(insert(second, "committed-one"));
    });
    expect((await pool.query("select 1 from workspace where id = $1", [second])).rowCount).toBe(1);
  });

  it("refuses an id that is not a UUID, without touching the database", async () => {
    await expect(withWorkspaceTx(pool, "1; drop table task", async () => 1)).rejects.toThrow(
      /UUID/,
    );
  });
});
