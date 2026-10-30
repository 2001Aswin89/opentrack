import type { Status } from "@/shared/schemas/status";

import type { Db } from "../tx";

/** Status queries (LLD-backend 3.2, 4.5). Every one leads with `workspace_id`. */

const COLUMNS = "id, project_id, name, category, position, version";

type Row = Record<string, unknown>;

export function toStatus(row: Row): Status {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    name: String(row.name),
    category: String(row.category) as Status["category"],
    position: String(row.position),
    version: Number(row.version),
  };
}

/** The project's statuses in board order. */
export async function listStatuses(
  db: Db,
  workspaceId: string,
  projectId: string,
): Promise<Status[]> {
  const { rows } = await db.query(
    `select ${COLUMNS} from status
     where workspace_id = $1 and project_id = $2
     order by position, id`,
    [workspaceId, projectId],
  );
  return rows.map(toStatus);
}

export async function findStatus(
  db: Db,
  workspaceId: string,
  id: string,
): Promise<Status | undefined> {
  const { rows } = await db.query(
    `select ${COLUMNS} from status where workspace_id = $1 and id = $2`,
    [workspaceId, id],
  );
  return rows[0] ? toStatus(rows[0]) : undefined;
}

export async function insertStatuses(
  db: Db,
  workspaceId: string,
  statuses: Status[],
  at: string,
): Promise<void> {
  if (statuses.length === 0) return;
  await db.query(
    `insert into status (id, workspace_id, project_id, name, category, position, version, created_at, updated_at)
     select * from unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::text[], $5::text[], $6::text[], $7::int[], $8::timestamptz[], $8::timestamptz[])`,
    [
      statuses.map((s) => s.id),
      statuses.map(() => workspaceId),
      statuses.map((s) => s.projectId),
      statuses.map((s) => s.name),
      statuses.map((s) => s.category),
      statuses.map((s) => s.position),
      statuses.map((s) => s.version),
      statuses.map(() => at),
    ],
  );
}

/** Name and category, raising the version by one while the stored version is `expectedVersion`. */
export async function updateStatus(
  db: Db,
  workspaceId: string,
  next: Status,
  expectedVersion: number,
  at: string,
): Promise<Status | undefined> {
  const { rows } = await db.query(
    `update status set name = $3, category = $4, version = version + 1, updated_at = $5
      where workspace_id = $1 and id = $2 and version = $6
      returning ${COLUMNS}`,
    [workspaceId, next.id, next.name, next.category, at, expectedVersion],
  );
  return rows[0] ? toStatus(rows[0]) : undefined;
}

/** New positions for several statuses at once; each one's version goes up by one. */
export async function setStatusPositions(
  db: Db,
  workspaceId: string,
  positions: Map<string, string>,
  at: string,
): Promise<void> {
  if (positions.size === 0) return;
  await db.query(
    `update status s set position = v.position, version = s.version + 1, updated_at = $4
       from unnest($2::uuid[], $3::text[]) as v(id, position)
      where s.workspace_id = $1 and s.id = v.id`,
    [workspaceId, [...positions.keys()], [...positions.values()], at],
  );
}

export async function deleteStatus(db: Db, workspaceId: string, id: string): Promise<void> {
  await db.query("delete from status where workspace_id = $1 and id = $2", [workspaceId, id]);
}

/** After a status changes category, its tasks become done or not done to match. */
export async function syncCompletion(
  db: Db,
  workspaceId: string,
  statusId: string,
  done: boolean,
  at: string,
): Promise<void> {
  await db.query(
    `update task
        set completed_at = ${done ? "coalesce(completed_at, $3)" : "null"}
      where workspace_id = $1 and status_id = $2`,
    done ? [workspaceId, statusId, at] : [workspaceId, statusId],
  );
}

/** Every task of a status, deleted ones too, in board order: id and whether it is live. */
export async function tasksOfStatus(
  db: Db,
  workspaceId: string,
  statusId: string,
): Promise<{ id: string; live: boolean }[]> {
  const { rows } = await db.query(
    `select id, deleted_at is null as live from task
     where workspace_id = $1 and status_id = $2
     order by position, id`,
    [workspaceId, statusId],
  );
  return rows.map((row) => ({ id: String(row.id), live: row.live === true }));
}

/** The position of the last live task of a status, or null when it has none. */
export async function lastLivePosition(
  db: Db,
  workspaceId: string,
  statusId: string,
): Promise<string | null> {
  const { rows } = await db.query(
    `select position from task
     where workspace_id = $1 and status_id = $2 and deleted_at is null
     order by position desc, id desc limit 1`,
    [workspaceId, statusId],
  );
  return rows[0] ? String(rows[0].position) : null;
}

/**
 * Moves the tasks to `toStatusId` with the given positions. Done or not done follows the two
 * categories as for any move; only live tasks get a new "updated" time.
 */
export async function moveTasksToStatus(
  db: Db,
  workspaceId: string,
  toStatusId: string,
  positions: Map<string, string>,
  categories: { from: string; to: string },
  at: string,
): Promise<void> {
  if (positions.size === 0) return;
  await db.query(
    `update task t
        set status_id = $2,
            position = v.position,
            completed_at = case
              when $5 = 'done' then (case when $4 = 'done' then t.completed_at else $6::timestamptz end)
              else null
            end,
            updated_at = case when t.deleted_at is null then $6::timestamptz else t.updated_at end
       from unnest($3::uuid[], $7::text[]) as v(id, position)
      where t.workspace_id = $1 and t.id = v.id`,
    [
      workspaceId,
      toStatusId,
      [...positions.keys()],
      categories.from,
      categories.to,
      at,
      [...positions.values()],
    ],
  );
}
