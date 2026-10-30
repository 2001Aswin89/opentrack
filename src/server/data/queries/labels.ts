import type { Label, LabelListItem } from "@/shared/schemas/label";

import type { Db } from "../tx";

/** Label queries (LLD-backend 3.2, 4.6). Every one leads with `workspace_id`. */

const COLUMNS = "id, name, color, version";

type Row = Record<string, unknown>;

export function toLabel(row: Row): Label {
  return {
    id: String(row.id),
    name: String(row.name),
    color: String(row.color) as Label["color"],
    version: Number(row.version),
  };
}

/** By name, ignoring case; with `counts`, how many live tasks use each. */
export async function listLabels(
  db: Db,
  workspaceId: string,
  counts: boolean,
): Promise<LabelListItem[]> {
  const { rows } = counts
    ? await db.query(
        `select l.id, l.name, l.color, l.version,
                count(t.id)::int as task_count
         from label l
         left join task_label tl on tl.workspace_id = l.workspace_id and tl.label_id = l.id
         left join task t on t.workspace_id = tl.workspace_id and t.id = tl.task_id
                          and t.deleted_at is null
         where l.workspace_id = $1
         group by l.workspace_id, l.id
         order by lower(l.name), l.name, l.id`,
        [workspaceId],
      )
    : await db.query(
        `select ${COLUMNS} from label where workspace_id = $1 order by lower(name), name, id`,
        [workspaceId],
      );
  return rows.map((row) =>
    counts ? { ...toLabel(row), taskCount: Number(row.task_count) } : toLabel(row),
  );
}

export async function findLabel(
  db: Db,
  workspaceId: string,
  id: string,
): Promise<Label | undefined> {
  const { rows } = await db.query(
    `select ${COLUMNS} from label where workspace_id = $1 and id = $2`,
    [workspaceId, id],
  );
  return rows[0] ? toLabel(rows[0]) : undefined;
}

export async function insertLabel(
  db: Db,
  workspaceId: string,
  label: Label,
  at: string,
): Promise<void> {
  await db.query(
    "insert into label (id, workspace_id, name, color, version, created_at) values ($1, $2, $3, $4, $5, $6)",
    [label.id, workspaceId, label.name, label.color, label.version, at],
  );
}

/** Name and colour, raising the version by one while the stored version is `expectedVersion`. */
export async function updateLabel(
  db: Db,
  workspaceId: string,
  next: Label,
  expectedVersion: number,
): Promise<Label | undefined> {
  const { rows } = await db.query(
    `update label set name = $3, color = $4, version = version + 1
      where workspace_id = $1 and id = $2 and version = $5
      returning ${COLUMNS}`,
    [workspaceId, next.id, next.name, next.color, expectedVersion],
  );
  return rows[0] ? toLabel(rows[0]) : undefined;
}

/** The label goes, and with it its links to tasks (they cascade). */
export async function deleteLabel(db: Db, workspaceId: string, id: string): Promise<void> {
  await db.query("delete from label where workspace_id = $1 and id = $2", [workspaceId, id]);
}
