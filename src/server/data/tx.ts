import type { Pool, PoolClient } from "./client";

/** The connection a query function runs on, inside a workspace transaction. */
export type Db = PoolClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs `work` in one transaction: commits when it returns, rolls back when it throws. For work
 * that belongs to no workspace, such as the maintenance runner.
 */
export async function withTx<T>(pool: Pool, work: (db: Db) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    const result = await work(db);
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    db.release();
  }
}

/**
 * Runs `work` in one transaction with `app.workspace_id` set for it (LLD-backend 3.3, 5.2). Row
 * level security reads that setting from M5; until then every query also filters on
 * `workspace_id` itself. The setting is transaction-local, so a pooled connection never carries
 * one workspace's id into another request. Commits when `work` returns, rolls back when it throws.
 */
export async function withWorkspaceTx<T>(
  pool: Pool,
  workspaceId: string,
  work: (db: Db) => Promise<T>,
): Promise<T> {
  if (!UUID.test(workspaceId)) throw new Error("A workspace id must be a UUID.");
  return withTx(pool, async (db) => {
    await db.query("select set_config('app.workspace_id', $1, true)", [workspaceId]);
    return work(db);
  });
}
