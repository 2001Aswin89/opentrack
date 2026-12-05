import type { Project, ProjectCounts } from "@/shared/schemas/project";

import type { Db } from "../tx";

/** Project queries (LLD-backend 3.2). Every one leads with `workspace_id`. */

const COLUMNS = "id, key, name, description, color, archived_at, version, created_at, updated_at";

type Row = Record<string, unknown>;

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value));

export function toProject(row: Row): Project {
  return {
    id: String(row.id),
    key: String(row.key),
    name: String(row.name),
    description: String(row.description),
    color: String(row.color) as Project["color"],
    archivedAt: row.archived_at === null ? null : iso(row.archived_at),
    version: Number(row.version),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function listProjects(
  db: Db,
  workspaceId: string,
  archived: boolean,
): Promise<Project[]> {
  const { rows } = await db.query(
    `select ${COLUMNS} from project
     where workspace_id = $1 and (archived_at is not null) = $2
     order by lower(name), name, id`,
    [workspaceId, archived],
  );
  return rows.map(toProject);
}

/** The keys and colours of every project, archived ones too, for suggesting a new one. */
export async function projectKeysAndColors(
  db: Db,
  workspaceId: string,
): Promise<{ keys: string[]; colors: string[] }> {
  const { rows } = await db.query(
    "select key, color from project where workspace_id = $1 order by created_at, id",
    [workspaceId],
  );
  return { keys: rows.map((row) => String(row.key)), colors: rows.map((row) => String(row.color)) };
}

/** Top-level tasks, and those not in a done status, per project (deleted tasks left out). */
export async function projectCounts(
  db: Db,
  workspaceId: string,
): Promise<Map<string, ProjectCounts>> {
  const { rows } = await db.query(
    `select t.project_id,
            count(*)::int as task_count,
            count(*) filter (where s.category <> 'done')::int as open_task_count
     from task t
     join status s on s.workspace_id = t.workspace_id and s.id = t.status_id
     where t.workspace_id = $1 and t.deleted_at is null and t.parent_id is null
     group by t.project_id`,
    [workspaceId],
  );
  return new Map(
    rows.map((row) => [
      String(row.project_id),
      { taskCount: Number(row.task_count), openTaskCount: Number(row.open_task_count) },
    ]),
  );
}

/** A project by id or key (any letter case); `lock` holds the row until the transaction ends. */
export async function findProject(
  db: Db,
  workspaceId: string,
  idOrKey: { id: string } | { key: string },
  lock = false,
): Promise<Project | undefined> {
  const byId = "id" in idOrKey;
  const { rows } = await db.query(
    `select ${COLUMNS} from project
     where workspace_id = $1 and ${byId ? "id = $2" : "key = $2"}${lock ? " for update" : ""}`,
    [workspaceId, byId ? idOrKey.id : idOrKey.key.toUpperCase()],
  );
  return rows[0] ? toProject(rows[0]) : undefined;
}

export async function insertProject(db: Db, workspaceId: string, project: Project): Promise<void> {
  await db.query(
    `insert into project (id, workspace_id, key, name, description, color, version, created_at, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      project.id,
      workspaceId,
      project.key,
      project.name,
      project.description,
      project.color,
      project.version,
      project.createdAt,
      project.updatedAt,
    ],
  );
}

/**
 * Writes name, description, colour and archive state, and raises the version by one, but only
 * while the stored version is still `expectedVersion`. Returns the new row, or undefined when
 * another change got there first.
 */
export async function updateProject(
  db: Db,
  workspaceId: string,
  next: Project,
  expectedVersion: number,
): Promise<Project | undefined> {
  const { rows } = await db.query(
    `update project
        set name = $3, description = $4, color = $5, archived_at = $6,
            version = version + 1, updated_at = $7
      where workspace_id = $1 and id = $2 and version = $8
      returning ${COLUMNS}`,
    [
      workspaceId,
      next.id,
      next.name,
      next.description,
      next.color,
      next.archivedAt,
      next.updatedAt,
      expectedVersion,
    ],
  );
  return rows[0] ? toProject(rows[0]) : undefined;
}
