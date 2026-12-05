import { addDays } from "@/shared/dates";
import { parseTaskReference } from "@/shared/domain/task-reference";
import { defaultSortDirection } from "@/shared/domain/tasks";
import type { Activity, ActivityPayload } from "@/shared/schemas/activity";
import type { Task, TaskCountGroup, TaskCounts, TaskFilter, TaskSort } from "@/shared/schemas/task";

import type { Db } from "../tx";

import { setTaskPositions } from "./columns";

/**
 * Task queries (LLD-backend 3.2, 4.4). Every one leads with `workspace_id`. Filtering, sorting and
 * the Task view mirror the browser store (`local-task-query.ts`, `local-task-view.ts`), and the
 * conformance suite keeps the two in step.
 */

type Row = Record<string, unknown>;

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value));
const isoOrNull = (value: unknown) => (value === null ? null : iso(value));

/** Who and when a query is for: "me" is the actor, "today" the viewer's day. */
export type TaskQueryContext = { workspaceId: string; today: string; actorId: string | null };

const SELECT_TASK = `
  select t.id, p.key as project_key, t.project_id, t.number, t.title, t.description, t.status_id,
         t.priority, t.assignee_id, t.parent_id, t.due_date::text as due_date, t.repeat, t.position,
         t.text_version, t.created_at, t.updated_at, t.completed_at,
         coalesce((
           select jsonb_agg(
                    jsonb_build_object('id', l.id, 'name', l.name, 'color', l.color, 'version', l.version)
                    order by tl.ordinal, l.id)
             from task_label tl
             join label l on l.workspace_id = tl.workspace_id and l.id = tl.label_id
            where tl.workspace_id = t.workspace_id and tl.task_id = t.id
         ), '[]'::jsonb) as labels,
         (select count(*)::int from task c
           where c.workspace_id = t.workspace_id and c.parent_id = t.id and c.deleted_at is null
         ) as subtask_count,
         (select count(*)::int from task c
            join status cs on cs.workspace_id = c.workspace_id and cs.id = c.status_id
           where c.workspace_id = t.workspace_id and c.parent_id = t.id and c.deleted_at is null
             and cs.category = 'done'
         ) as subtask_done_count
    from task t
    join project p on p.workspace_id = t.workspace_id and p.id = t.project_id
    join status s on s.workspace_id = t.workspace_id and s.id = t.status_id`;

export function toTask(row: Row): Task {
  return {
    id: String(row.id),
    key: `${String(row.project_key)}-${Number(row.number)}`,
    projectId: String(row.project_id),
    number: Number(row.number),
    title: String(row.title),
    description: String(row.description),
    statusId: String(row.status_id),
    priority: Number(row.priority) as Task["priority"],
    assigneeId: row.assignee_id === null ? null : String(row.assignee_id),
    parentId: row.parent_id === null ? null : String(row.parent_id),
    dueDate: row.due_date === null ? null : String(row.due_date),
    repeat: (row.repeat ?? null) as Task["repeat"],
    position: String(row.position),
    labels: row.labels as Task["labels"],
    subtaskCount: Number(row.subtask_count),
    subtaskDoneCount: Number(row.subtask_done_count),
    textVersion: Number(row.text_version),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    completedAt: isoOrNull(row.completed_at),
  };
}

/** The conditions a filter means, with their values (`$1` is the workspace, `$2` the project). */
function conditions(filter: TaskFilter, ctx: TaskQueryContext) {
  const params: unknown[] = [ctx.workspaceId, filter.projectId];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const where = ["t.workspace_id = $1", "t.deleted_at is null", "t.project_id = $2"];

  if (filter.statusId) where.push(`t.status_id = ${add(filter.statusId)}`);
  if (filter.statusIds?.length) where.push(`t.status_id = any(${add(filter.statusIds)}::uuid[])`);

  const parent = filter.parentId ?? "none";
  where.push(parent === "none" ? "t.parent_id is null" : `t.parent_id = ${add(parent)}`);

  if (filter.priority?.length) where.push(`t.priority = any(${add(filter.priority)}::int[])`);
  if (filter.labelId?.length) {
    where.push(
      `exists (select 1 from task_label tl where tl.workspace_id = t.workspace_id
                 and tl.task_id = t.id and tl.label_id = any(${add(filter.labelId)}::uuid[]))`,
    );
  }

  if (filter.assigneeId === "none") where.push("t.assignee_id is null");
  else if (filter.assigneeId === "me") {
    where.push(ctx.actorId ? `t.assignee_id = ${add(ctx.actorId)}` : "false");
  } else if (filter.assigneeId !== undefined)
    where.push(`t.assignee_id = ${add(filter.assigneeId)}`);

  const today = filter.today ?? ctx.today;
  switch (filter.due) {
    case "none":
      where.push("t.due_date is null");
      break;
    case "today":
      where.push(`t.due_date = ${add(today)}::date`);
      break;
    case "week":
      where.push(
        `t.due_date >= ${add(today)}::date and t.due_date <= ${add(addDays(today, 6))}::date`,
      );
      break;
    case "overdue":
      where.push(`t.due_date < ${add(today)}::date and t.completed_at is null`);
      break;
  }

  const q = filter.q?.trim();
  if (q) {
    const text = `position(lower(${add(q)}) in lower(t.title || E'\\n' || t.description)) > 0`;
    // "WEB-12" or "12" also finds the task with that number, in the project with that key (S48-01).
    const reference = parseTaskReference(q);
    const byNumber = reference
      ? ` or (t.number = ${add(reference.number)}${
          reference.key
            ? ` and exists (select 1 from project p where p.workspace_id = t.workspace_id and p.id = t.project_id and p.key = ${add(reference.key)})`
            : ""
        })`
      : "";
    where.push(`(${text}${byNumber})`);
  }
  return { where: where.join(" and "), params };
}

/** Board order: the status's place, then the task's place in it, then the id as a tie-break. */
const BOARD_ORDER = "s.position, t.position, t.id";

function orderBy(sort: TaskSort = "board", dir?: "asc" | "desc"): string {
  const direction = dir ?? defaultSortDirection(sort);
  switch (sort) {
    case "board":
      return BOARD_ORDER;
    case "updated":
      return `t.updated_at ${direction}, ${BOARD_ORDER}`;
    case "created":
      return `t.created_at ${direction}, ${BOARD_ORDER}`;
    case "priority":
      return `t.priority ${direction}, ${BOARD_ORDER}`;
    case "due":
      // Tasks without a due date always come last, in either direction.
      return `(t.due_date is null), t.due_date ${direction}, ${BOARD_ORDER}`;
  }
}

/**
 * Upcoming (S50-01): open tasks due on or before `last`, overdue ones included, in every project
 * that is not archived; by due date, project key and number. Served by task_due_idx.
 */
export async function upcomingTasks(
  db: Db,
  workspaceId: string,
  last: string,
  limit: number,
): Promise<Task[]> {
  const { rows } = await db.query(
    `${SELECT_TASK}
     where t.workspace_id = $1 and t.deleted_at is null and t.due_date is not null
       and t.due_date <= $2::date and t.completed_at is null and p.archived_at is null
     order by t.due_date, p.key, t.number
     limit ${limit}`,
    [workspaceId, last],
  );
  return rows.map(toTask);
}

/** One page of the tasks a filter means, `limit` of them after skipping `offset`. */
export async function listTasks(
  db: Db,
  filter: TaskFilter,
  ctx: TaskQueryContext,
  page: { limit: number; offset: number },
): Promise<Task[]> {
  const { where, params } = conditions(filter, ctx);
  const { rows } = await db.query(
    `${SELECT_TASK} where ${where} order by ${orderBy(filter.sort, filter.dir)}
     limit ${page.limit} offset ${page.offset}`,
    params,
  );
  return rows.map(toTask);
}

/** How many tasks match, in total and per status (the board's columns). */
export async function countTasksByStatus(
  db: Db,
  filter: TaskFilter,
  ctx: TaskQueryContext,
): Promise<TaskCounts> {
  return countBy(db, filter, ctx, "status");
}

export async function countBy(
  db: Db,
  filter: TaskFilter,
  ctx: TaskQueryContext,
  by: TaskCountGroup,
): Promise<TaskCounts> {
  const { where, params } = conditions(filter, ctx);
  const key = by === "status" ? "t.status_id::text" : "t.priority::text";
  const { rows } = await db.query(
    `select ${key} as k, count(*)::int as n from task t where ${where} group by 1`,
    params,
  );
  return Object.fromEntries(rows.map((row) => [String(row.k), Number(row.n)]));
}

/** A live task by id, `lock` holding its row until the transaction ends. */
export async function findTask(
  db: Db,
  workspaceId: string,
  id: string,
  lock = false,
): Promise<Task | undefined> {
  const { rows } = await db.query(
    `${SELECT_TASK} where t.workspace_id = $1 and t.id = $2 and t.deleted_at is null
     ${lock ? "for update of t" : ""}`,
    [workspaceId, id],
  );
  return rows[0] ? toTask(rows[0]) : undefined;
}

export async function findTaskByKey(
  db: Db,
  workspaceId: string,
  projectKey: string,
  number: number,
): Promise<Task | undefined> {
  const { rows } = await db.query(
    `${SELECT_TASK} where t.workspace_id = $1 and p.key = $2 and t.number = $3
       and t.deleted_at is null`,
    [workspaceId, projectKey, number],
  );
  return rows[0] ? toTask(rows[0]) : undefined;
}

/** A task that may be deleted: just what a restore needs to know. */
export async function findTaskIncludingDeleted(
  db: Db,
  workspaceId: string,
  id: string,
): Promise<{ id: string; projectId: string; deletedAt: Date | null } | undefined> {
  const { rows } = await db.query(
    "select id, project_id, deleted_at from task where workspace_id = $1 and id = $2 for update",
    [workspaceId, id],
  );
  const row = rows[0];
  return row
    ? {
        id: String(row.id),
        projectId: String(row.project_id),
        deletedAt: row.deleted_at instanceof Date ? row.deleted_at : null,
      }
    : undefined;
}

/** The next task number of a project, counting up for good (a deleted task keeps its number). */
export async function nextTaskNumber(
  db: Db,
  workspaceId: string,
  projectId: string,
): Promise<number> {
  const { rows } = await db.query(
    `update project set next_task_number = next_task_number + 1
      where workspace_id = $1 and id = $2
      returning next_task_number - 1 as number`,
    [workspaceId, projectId],
  );
  return Number(rows[0]?.number);
}

export { columnTasks, lockColumns } from "./columns";

export type NewTask = {
  id: string;
  projectId: string;
  number: number;
  title: string;
  description: string;
  statusId: string;
  priority: number;
  assigneeId: string | null;
  parentId: string | null;
  dueDate: string | null;
  repeat: Task["repeat"];
  position: string;
  createdBy: string | null;
  at: string;
  completedAt: string | null;
};

export async function insertTask(db: Db, workspaceId: string, task: NewTask): Promise<void> {
  await db.query(
    `insert into task (id, workspace_id, project_id, number, title, description, status_id, priority,
                       assignee_id, parent_id, due_date, position, created_by, created_at, updated_at,
                       completed_at, repeat)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::date, $12, $13, $14, $14, $15, $16)`,
    [
      task.id,
      workspaceId,
      task.projectId,
      task.number,
      task.title,
      task.description,
      task.statusId,
      task.priority,
      task.assigneeId,
      task.parentId,
      task.dueDate,
      task.position,
      task.createdBy,
      task.at,
      task.completedAt,
      task.repeat,
    ],
  );
}

/** The task no longer repeats: the next one has taken the repeat over (S53-03). */
export async function clearTaskRepeat(db: Db, workspaceId: string, id: string): Promise<void> {
  await db.query("update task set repeat = null where workspace_id = $1 and id = $2", [
    workspaceId,
    id,
  ]);
}

/** Replaces the task's labels, keeping the order given. */
export async function setTaskLabels(
  db: Db,
  workspaceId: string,
  taskId: string,
  labelIds: string[],
): Promise<void> {
  await db.query("delete from task_label where workspace_id = $1 and task_id = $2", [
    workspaceId,
    taskId,
  ]);
  if (labelIds.length === 0) return;
  await db.query(
    `insert into task_label (workspace_id, task_id, label_id, ordinal)
     select $1, $2, id, ordinality - 1 from unnest($3::uuid[]) with ordinality as l(id, ordinality)`,
    [workspaceId, taskId, labelIds],
  );
}

export type TaskChanges = {
  title: string;
  description: string;
  priority: number;
  assigneeId: string | null;
  dueDate: string | null;
  repeat: Task["repeat"];
  textVersion: number;
  at: string;
};

export async function updateTaskFields(
  db: Db,
  workspaceId: string,
  id: string,
  changes: TaskChanges,
): Promise<void> {
  await db.query(
    `update task set title = $3, description = $4, priority = $5, assignee_id = $6,
                     due_date = $7::date, text_version = $8, updated_at = $9, repeat = $10
      where workspace_id = $1 and id = $2`,
    [
      workspaceId,
      id,
      changes.title,
      changes.description,
      changes.priority,
      changes.assigneeId,
      changes.dueDate,
      changes.textVersion,
      changes.at,
      changes.repeat,
    ],
  );
}

/** Puts the task in a status at a position, and renumbers neighbours whose keys had run out. */
export async function placeTask(
  db: Db,
  workspaceId: string,
  id: string,
  placement: { statusId: string; position: string; completedAt: string | null; at: string },
  renumbered: Map<string, string>,
): Promise<void> {
  await db.query(
    `update task set status_id = $3, position = $4, completed_at = $5, updated_at = $6
      where workspace_id = $1 and id = $2`,
    [workspaceId, id, placement.statusId, placement.position, placement.completedAt, placement.at],
  );
  await setTaskPositions(db, workspaceId, renumbered);
}

/** Soft delete: the task and its live subtasks leave every list but keep their numbers. */
export async function softDeleteTask(
  db: Db,
  workspaceId: string,
  id: string,
  at: string,
): Promise<void> {
  await db.query(
    `update task set deleted_at = $3, updated_at = $3
      where workspace_id = $1 and (id = $2 or parent_id = $2) and deleted_at is null`,
    [workspaceId, id, at],
  );
}

/** Undo of a delete: the task and the subtasks deleted at the same moment come back. */
export async function restoreTask(
  db: Db,
  workspaceId: string,
  id: string,
  deletedAt: Date,
  at: string,
): Promise<void> {
  await db.query(
    `update task set deleted_at = null, updated_at = $4
      where workspace_id = $1 and (id = $2 or parent_id = $2) and deleted_at = $3`,
    [workspaceId, id, deletedAt, at],
  );
}

/** Which of these labels exist, by id: their names, for history and for checking. */
export async function labelNames(
  db: Db,
  workspaceId: string,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { rows } = await db.query(
    "select id, name from label where workspace_id = $1 and id = any($2::uuid[])",
    [workspaceId, ids],
  );
  return new Map(rows.map((row) => [String(row.id), String(row.name)]));
}

/** The facts about a task that parent checks need. */
export async function findParentCandidate(
  db: Db,
  workspaceId: string,
  id: string,
): Promise<
  { id: string; projectId: string; parentId: string | null; deletedAt: string | null } | undefined
> {
  const { rows } = await db.query(
    "select id, project_id, parent_id, deleted_at from task where workspace_id = $1 and id = $2",
    [workspaceId, id],
  );
  const row = rows[0];
  return row
    ? {
        id: String(row.id),
        projectId: String(row.project_id),
        parentId: row.parent_id === null ? null : String(row.parent_id),
        deletedAt: isoOrNull(row.deleted_at),
      }
    : undefined;
}

/** A task's history, newest first. */
export async function listActivity(
  db: Db,
  workspaceId: string,
  taskId: string,
): Promise<Activity[]> {
  const { rows } = await db.query(
    `select id, task_id, actor_id, payload, created_at from activity
     where workspace_id = $1 and task_id = $2
     order by created_at desc, id desc`,
    [workspaceId, taskId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    taskId: String(row.task_id),
    actorId: row.actor_id === null ? null : String(row.actor_id),
    payload: row.payload as ActivityPayload,
    createdAt: iso(row.created_at),
  }));
}
