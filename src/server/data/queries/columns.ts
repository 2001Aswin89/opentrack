import type { Db } from "../tx";

/**
 * A board column's tasks: reading them in order, locking the column, and giving tasks new
 * positions. Shared by the task service and the maintenance runner, which the command line starts
 * under plain Node, so this file imports no path aliases.
 */

/** The live tasks of a column in board order, leaving one out; for placing a task among them. */
export async function columnTasks(
  db: Db,
  workspaceId: string,
  statusId: string,
  excludeId?: string,
): Promise<{ id: string; position: string }[]> {
  const { rows } = await db.query(
    `select id, position from task
     where workspace_id = $1 and status_id = $2 and deleted_at is null
       and ($3::uuid is null or id <> $3)
     order by position, id`,
    [workspaceId, statusId, excludeId ?? null],
  );
  return rows.map((row) => ({ id: String(row.id), position: String(row.position) }));
}

/** Locks the columns for the rest of the transaction, in a fixed order so moves cannot deadlock. */
export async function lockColumns(db: Db, workspaceId: string, statusIds: string[]): Promise<void> {
  for (const id of [...new Set(statusIds)].sort()) {
    await db.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [
      `column:${workspaceId}:${id}`,
    ]);
  }
}

/** Gives each listed task its new position (task id to key). */
export async function setTaskPositions(
  db: Db,
  workspaceId: string,
  positions: ReadonlyMap<string, string>,
): Promise<void> {
  if (positions.size === 0) return;
  await db.query(
    `update task t set position = v.position
       from unnest($2::uuid[], $3::text[]) as v(id, position)
      where t.workspace_id = $1 and t.id = v.id`,
    [workspaceId, [...positions.keys()], [...positions.values()]],
  );
}
