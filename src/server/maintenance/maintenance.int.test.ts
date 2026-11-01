import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { loadMaintenanceSettings, type MaintenanceSettings } from "../config/maintenance";
import { loadDatabaseSettings } from "../config/database";
import { connectDirect, createPool, type Pool } from "../data/client";
import { migrate, readMigrations } from "../data/migrate";
import { takeMaintenanceLock } from "../data/queries/maintenance";
import { addProject, addTask, addWorkspace, scratchDatabase } from "../data/testing/database";
import { withTx } from "../data/tx";

import { runMaintenance } from "./runner";

/**
 * The maintenance runner against a real database (docs/TEST-PLAN.md S27-02 to S27-06). It works on
 * the whole instance, so these tests use a database of their own.
 */

const MIGRATIONS_DIR = fileURLToPath(new URL("../../../migrations", import.meta.url));
const NOW = new Date("2026-11-01T10:00:00Z");
const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS);

let pool: Pool;
let drop: () => Promise<void>;

beforeAll(async () => {
  const database = await scratchDatabase();
  drop = database.drop;
  const client = await connectDirect(database.url);
  try {
    await migrate(client, await readMigrations(MIGRATIONS_DIR));
  } finally {
    await client.end();
  }
  pool = createPool({
    ...loadDatabaseSettings({}),
    url: database.url,
    poolMax: 4,
    idleTransactionTimeoutMs: 30_000,
  });
});

afterAll(async () => {
  await pool.end();
  await drop();
});

// The runner looks after every workspace, so each test starts with none.
beforeEach(async () => {
  await pool.query("truncate workspace cascade");
});

const settings = (changes: Partial<MaintenanceSettings> = {}): MaintenanceSettings => ({
  ...loadMaintenanceSettings({}),
  ...changes,
});
const run = (changes: Partial<MaintenanceSettings> = {}, extra: object = {}) =>
  runMaintenance({ pool, settings: settings(changes), now: () => NOW, ...extra });

type Ids = { workspaceId: string; projectId: string; statusId: string };

async function workspace(): Promise<Ids> {
  const workspaceId = await addWorkspace(pool);
  return { workspaceId, ...(await addProject(pool, workspaceId)) };
}

async function removeTask(ids: Ids, taskId: string, deletedAt: Date) {
  await pool.query("update task set deleted_at = $3 where workspace_id = $1 and id = $2", [
    ids.workspaceId,
    taskId,
    deletedAt,
  ]);
}

async function addActivity(ids: Ids, taskId: string, createdAt: Date) {
  const id = randomUUID();
  await pool.query(
    `insert into activity (id, workspace_id, task_id, type, created_at)
     values ($1, $2, $3, 'task.updated', $4)`,
    [id, ids.workspaceId, taskId, createdAt],
  );
  return id;
}

const taskIds = async (ids: Ids) =>
  (
    await pool.query("select id from task where workspace_id = $1 order by number", [
      ids.workspaceId,
    ])
  ).rows.map((row) => String(row.id));

describe("S27-02 purging deleted tasks", () => {
  it("removes tasks deleted longer ago than the retention, with everything that hangs on them", async () => {
    const ids = await workspace();
    const old = await addTask(pool, ids, 1);
    const recent = await addTask(pool, ids, 2);
    const live = await addTask(pool, ids, 3);
    const parent = await addTask(pool, ids, 4);
    const subtask = await addTask(pool, ids, 5);
    await pool.query("update task set parent_id = $3 where workspace_id = $1 and id = $2", [
      ids.workspaceId,
      subtask,
      parent,
    ]);
    const label = randomUUID();
    await pool.query("insert into label (id, workspace_id, name) values ($1, $2, 'Bug')", [
      label,
      ids.workspaceId,
    ]);
    await pool.query(
      "insert into task_label (workspace_id, task_id, label_id) values ($1, $2, $3)",
      [ids.workspaceId, old, label],
    );
    await addActivity(ids, old, daysAgo(40));
    await removeTask(ids, old, daysAgo(31));
    await removeTask(ids, parent, daysAgo(45));
    await removeTask(ids, subtask, daysAgo(45));
    await removeTask(ids, recent, daysAgo(29));

    const result = await run({ softDeleteRetentionDays: 30 });

    expect(result).toMatchObject({ ran: true, counts: { "purge-deleted": 3 } });
    expect(await taskIds(ids)).toEqual([recent, live]);
    const rest = async (table: string) =>
      Number(
        (
          await pool.query(`select count(*) as n from ${table} where workspace_id = $1`, [
            ids.workspaceId,
          ])
        ).rows[0]?.n,
      );
    expect(await rest("task_label")).toBe(0);
    expect(await rest("activity")).toBe(0);
    expect(await rest("label")).toBe(1);
  });

  it("works through every workspace, in batches", async () => {
    const first = await workspace();
    const second = await workspace();
    for (const ids of [first, second]) {
      for (let n = 1; n <= 5; n += 1)
        await removeTask(ids, await addTask(pool, ids, n), daysAgo(90));
      await addTask(pool, ids, 6);
    }
    const result = await run({ softDeleteRetentionDays: 30, batchSize: 3 });
    expect(result).toMatchObject({ ran: true, counts: { "purge-deleted": 10 } });
    expect(await taskIds(first)).toHaveLength(1);
    expect(await taskIds(second)).toHaveLength(1);
  });
});

describe("S27-03 pruning activity", () => {
  it("keeps all history when retention is 0", async () => {
    const ids = await workspace();
    const task = await addTask(pool, ids, 1);
    await addActivity(ids, task, daysAgo(2000));
    const result = await run({ activityRetentionDays: 0 });
    expect(result).toMatchObject({ ran: true, counts: { "activity-retention": 0 } });
    const { rows } = await pool.query("select count(*) as n from activity where task_id = $1", [
      task,
    ]);
    expect(Number(rows[0]?.n)).toBe(1);
  });

  it("removes only history older than the retention", async () => {
    const ids = await workspace();
    const task = await addTask(pool, ids, 1);
    await addActivity(ids, task, daysAgo(120));
    await addActivity(ids, task, daysAgo(91));
    const newer = await addActivity(ids, task, daysAgo(89));
    const newest = await addActivity(ids, task, daysAgo(1));
    const result = await run({ activityRetentionDays: 90, batchSize: 1 });
    expect(result).toMatchObject({ ran: true, counts: { "activity-retention": 2 } });
    const { rows } = await pool.query(
      "select id from activity where task_id = $1 order by created_at",
      [task],
    );
    expect(rows.map((row) => row.id)).toEqual([newer, newest]);
  });
});

describe("S27-04 re-keying long positions", () => {
  const LONG = "a0VVVVVVVVVVVVVVVV";

  async function setPosition(taskId: string, position: string) {
    await pool.query("update task set position = $2 where id = $1", [taskId, position]);
  }
  const positions = async (ids: Ids) =>
    (
      await pool.query(
        "select id, position from task where workspace_id = $1 and deleted_at is null order by position, id",
        [ids.workspaceId],
      )
    ).rows.map((row) => ({ id: String(row.id), position: String(row.position) }));

  it("gives a column short keys again, in the same order", async () => {
    const ids = await workspace();
    const [a, b, c, d] = [
      await addTask(pool, ids, 1),
      await addTask(pool, ids, 2),
      await addTask(pool, ids, 3),
      await addTask(pool, ids, 4),
    ];
    await setPosition(a, "a0");
    await setPosition(b, `${LONG}1`);
    await setPosition(c, `${LONG}2`);
    await setPosition(d, "a2");

    const result = await run();

    expect(result).toMatchObject({ ran: true, counts: { renormalise: 1 } });
    const column = await positions(ids);
    expect(column.map((task) => task.id)).toEqual([a, b, c, d]);
    expect(column.every((task) => task.position.length <= 12)).toBe(true);
    expect(new Set(column.map((task) => task.position)).size).toBe(4);
    // Nothing is left to do.
    expect(await run()).toMatchObject({ counts: { renormalise: 0 } });
  });

  it("leaves a column with short keys, and a deleted task's key, alone", async () => {
    const ids = await workspace();
    const short = await addTask(pool, ids, 1);
    const deleted = await addTask(pool, ids, 2);
    await setPosition(short, "a5");
    await setPosition(deleted, `${LONG}9`);
    await removeTask(ids, deleted, daysAgo(1));

    expect(await run()).toMatchObject({ counts: { renormalise: 0 } });
    expect(await positions(ids)).toEqual([{ id: short, position: "a5" }]);
    const { rows } = await pool.query("select position from task where id = $1", [deleted]);
    expect(rows[0]?.position).toBe(`${LONG}9`);
  });
});

describe("S27-05 one runner at a time", () => {
  it("does nothing while another runner holds the lock, and works once it is released", async () => {
    const ids = await workspace();
    await removeTask(ids, await addTask(pool, ids, 1), daysAgo(90));

    const held = await pool.connect();
    await held.query("begin");
    expect(await takeMaintenanceLock(held)).toBe(true);
    try {
      expect(await run()).toEqual({ ran: false });
      expect(await taskIds(ids)).toHaveLength(1);
    } finally {
      await held.query("rollback");
      held.release();
    }

    expect(await run()).toMatchObject({ ran: true, counts: { "purge-deleted": 1 } });
    expect(await taskIds(ids)).toHaveLength(0);
  });

  it("holds the lock only for its own transaction", async () => {
    await run();
    const free = await withTx(pool, (db) => takeMaintenanceLock(db));
    expect(free).toBe(true);
  });
});

describe("S27-06 one task, and the time budget", () => {
  it("runs only the task asked for", async () => {
    const ids = await workspace();
    const old = await addTask(pool, ids, 1);
    const long = await addTask(pool, ids, 2);
    await removeTask(ids, old, daysAgo(90));
    await pool.query("update task set position = $2 where id = $1", [long, "a0VVVVVVVVVVVVVVVV"]);

    const result = await run({}, { only: "renormalise" });

    expect(result).toEqual({ ran: true, counts: { renormalise: 1 } });
    expect(await taskIds(ids)).toHaveLength(2);
  });

  it("stops between batches when the budget is used up, and the next run carries on", async () => {
    const ids = await workspace();
    for (let n = 1; n <= 6; n += 1) await removeTask(ids, await addTask(pool, ids, n), daysAgo(90));
    // A clock that moves a second every time it is read: two batches fit in the budget.
    const ticking = () => {
      let now = 0;
      return () => (now += 1000);
    };
    const options = { budgetMs: 2500, batchSize: 2, softDeleteRetentionDays: 30 };

    const first = await run(options, { clock: ticking() });
    expect(first).toMatchObject({ counts: { "purge-deleted": 4 } });
    expect(await taskIds(ids)).toHaveLength(2);

    const second = await run(options, { clock: ticking() });
    expect(second).toMatchObject({ counts: { "purge-deleted": 2 } });
    expect(await taskIds(ids)).toHaveLength(0);
  });
});
