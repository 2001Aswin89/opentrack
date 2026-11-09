import type { Db } from "../tx";

/**
 * Housekeeping queries (LLD-backend 8). They work across every workspace, since one runner looks
 * after the whole instance, and take at most `limit` rows at a time. Like columns.ts, this file
 * imports no path aliases, so the command line can run it under plain Node.
 */

/** One number for the whole instance: the transaction holding it is the one runner. */
const MAINTENANCE_LOCK = 727_276;

/** Takes the runner's lock until the transaction ends; false when another runner holds it. */
export async function takeMaintenanceLock(db: Db): Promise<boolean> {
  const { rows } = await db.query("select pg_try_advisory_xact_lock($1::bigint) as locked", [
    MAINTENANCE_LOCK,
  ]);
  return rows[0]?.locked === true;
}

/**
 * Deletes tasks that were deleted before `before`, for good. Their subtasks, labels and history
 * go with them (the foreign keys cascade). Tasks another transaction is changing are left for
 * the next run.
 */
export async function purgeDeletedTasks(db: Db, before: Date, limit: number): Promise<number> {
  const { rowCount } = await db.query(
    `delete from task where (workspace_id, id) in (
       select workspace_id, id from task
        where deleted_at < $1
        order by deleted_at, id
        limit $2
        for update skip locked)`,
    [before.toISOString(), limit],
  );
  return rowCount ?? 0;
}

/** Deletes history written before `before`. */
export async function pruneActivity(db: Db, before: Date, limit: number): Promise<number> {
  const { rowCount } = await db.query(
    `delete from activity where (workspace_id, id) in (
       select workspace_id, id from activity
        where created_at < $1
        order by created_at, id
        limit $2
        for update skip locked)`,
    [before.toISOString(), limit],
  );
  return rowCount ?? 0;
}

/** Removes sessions that ended before `now` (TEST-PLAN S58-06), through `session_expires_idx`. */
export async function purgeEndedSessions(db: Db, now: Date, limit: number): Promise<number> {
  const { rowCount } = await db.query(
    `delete from session where token_hash in (
       select token_hash from session
        where expires_at <= $1
        order by expires_at
        limit $2
        for update skip locked)`,
    [now.toISOString(), limit],
  );
  return rowCount ?? 0;
}

export type ColumnRef = { workspaceId: string; statusId: string };

/** Columns where a live task has a position key longer than `length`. */
export async function columnsWithLongKeys(
  db: Db,
  length: number,
  limit: number,
): Promise<ColumnRef[]> {
  const { rows } = await db.query(
    `select distinct workspace_id, status_id from task
      where deleted_at is null and char_length(position) > $1
      limit $2`,
    [length, limit],
  );
  return rows.map((row) => ({
    workspaceId: String(row.workspace_id),
    statusId: String(row.status_id),
  }));
}
