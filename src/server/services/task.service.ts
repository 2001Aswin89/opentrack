import { addDays } from "@/shared/dates";
import { keyAfter, placeAmong } from "@/shared/domain/ordering";
import { nextDueDate } from "@/shared/domain/repeat";
import {
  assertTextVersion,
  assertValidParent,
  completedAtAfterMove,
  diffFields,
  parseTaskKey,
} from "@/shared/domain/tasks";
import { AppError } from "@/shared/errors";
import { clampPageSize, DEFAULT_PAGE_SIZE, parseOffsetCursor } from "@/shared/pagination";
import type { Activity, ActivityPayload } from "@/shared/schemas/activity";
import type { Status } from "@/shared/schemas/status";
import {
  CreateTaskInputSchema,
  MoveTaskInputSchema,
  TaskFilterSchema,
  UPCOMING_LIMIT,
  UpcomingQuerySchema,
  UpdateTaskInputSchema,
  type CreateTaskInput,
  type MoveTaskInput,
  type Task,
  type TaskCountGroup,
  type TaskCounts,
  type TaskFilter,
  type UpcomingQuery,
  type UpdateTaskInput,
} from "@/shared/schemas/task";
import { parseOrThrow } from "@/shared/validation";

import type { Page } from "@/client/repositories";

import { insertActivity } from "../data/queries/activity";
import { findProject } from "../data/queries/projects";
import { findStatus, listStatuses } from "../data/queries/statuses";
import {
  clearTaskRepeat,
  columnTasks,
  countBy,
  findParentCandidate,
  findTask,
  findTaskByKey,
  findTaskIncludingDeleted,
  insertTask,
  labelNames,
  listActivity,
  listTasks as selectTasks,
  lockColumns,
  nextTaskNumber,
  placeTask,
  restoreTask as undoDelete,
  setTaskLabels,
  softDeleteTask,
  upcomingTasks as selectUpcoming,
  updateTaskFields,
} from "../data/queries/tasks";
import { withWorkspaceTx, type Db } from "../data/tx";

import { invalid, isUuid, notFound, queryContext, type ServiceContext } from "./context";
import { requireWritableProject } from "./project.service";

/** A repeating task's subtasks copied to its next one, at most (S53-07). */
const SUBTASK_LIMIT = 200;

/** Tasks (LLD-backend 4.4). Each change runs in one transaction: a rejected part changes nothing. */

const entry = (
  ctx: ServiceContext,
  taskId: string,
  payload: ActivityPayload,
  at: string,
): Activity => ({
  id: ctx.newId(),
  taskId,
  actorId: ctx.actorId,
  payload,
  createdAt: at,
});

/** A task is assigned to a member of its workspace, or to nobody (S61-07). */
async function requireAssignee(
  db: Db,
  ctx: ServiceContext,
  assigneeId: string | null | undefined,
): Promise<void> {
  if (!assigneeId || assigneeId === ctx.actorId) return;
  const { rowCount } = await db.query(
    "select 1 from membership where workspace_id = $1 and user_id::text = $2",
    [ctx.workspaceId, assigneeId],
  );
  if (!rowCount) throw invalid("assigneeId", "not_a_member");
}

/** The labels' names in the order given (duplicates once); unknown ones are a validation error. */
async function requireLabels(db: Db, ctx: ServiceContext, ids: readonly string[]) {
  const unique = [...new Set(ids)];
  const names = await labelNames(db, ctx.workspaceId, unique);
  if (unique.some((id) => !names.has(id))) throw invalid("labelIds", "unknown_label");
  return { ids: unique, names: unique.map((id) => names.get(id) ?? "") };
}

async function requireTask(db: Db, ctx: ServiceContext, id: string, lock = false): Promise<Task> {
  const task = isUuid(id) ? await findTask(db, ctx.workspaceId, id, lock) : undefined;
  if (!task) throw notFound(`task ${id}`);
  return task;
}

async function requireStatus(db: Db, ctx: ServiceContext, projectId: string, statusId: string) {
  const status = isUuid(statusId) ? await findStatus(db, ctx.workspaceId, statusId) : undefined;
  if (!status || status.projectId !== projectId) throw invalid("statusId", "not_in_project");
  return status;
}

export async function listTasks(
  ctx: ServiceContext,
  filter: TaskFilter,
  options?: { cursor?: string; limit?: number },
): Promise<Page<Task>> {
  const parsed = parseOrThrow(TaskFilterSchema, filter);
  const offset = parseOffsetCursor(options?.cursor);
  if (offset === null) throw new AppError("bad_request", "Invalid cursor");
  const limit = clampPageSize(options?.limit ?? DEFAULT_PAGE_SIZE);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    await requireProjectById(db, ctx, parsed.projectId);
    // One more than asked for, to know whether another page follows.
    const rows = await selectTasks(db, parsed, queryContext(ctx), { limit: limit + 1, offset });
    const more = rows.length > limit;
    return { data: rows.slice(0, limit), nextCursor: more ? String(offset + limit) : null };
  });
}

async function requireProjectById(db: Db, ctx: ServiceContext, projectId: string) {
  const project = await findProject(db, ctx.workspaceId, { id: projectId });
  if (!project) throw notFound(`project ${projectId}`);
  return project;
}

export async function countTasks(
  ctx: ServiceContext,
  filter: TaskFilter,
  by: TaskCountGroup,
): Promise<TaskCounts> {
  const parsed = parseOrThrow(TaskFilterSchema, filter);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    await requireProjectById(db, ctx, parsed.projectId);
    return countBy(db, parsed, queryContext(ctx), by);
  });
}

/** What is due across every active project (S50-01). */
export async function upcomingTasks(ctx: ServiceContext, query: UpcomingQuery): Promise<Task[]> {
  const { today, days } = parseOrThrow(UpcomingQuerySchema, query);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, (db) =>
    selectUpcoming(db, ctx.workspaceId, addDays(today, days), UPCOMING_LIMIT),
  );
}

export async function getTask(ctx: ServiceContext, id: string): Promise<Task> {
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, (db) => requireTask(db, ctx, id));
}

export async function getTaskByKey(ctx: ServiceContext, key: string): Promise<Task> {
  const parsed = parseTaskKey(key);
  const task = parsed
    ? await withWorkspaceTx(ctx.pool, ctx.workspaceId, (db) =>
        findTaskByKey(db, ctx.workspaceId, parsed.projectKey, parsed.number),
      )
    : undefined;
  if (!task) throw notFound(`task ${key}`);
  return task;
}

export async function createTask(ctx: ServiceContext, input: CreateTaskInput): Promise<Task> {
  const parsed = parseOrThrow(CreateTaskInputSchema, input);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const project = await requireWritableProject(db, ctx, parsed.projectId);
    const status = parsed.statusId
      ? await requireStatus(db, ctx, project.id, parsed.statusId)
      : (await listStatuses(db, ctx.workspaceId, project.id))[0];
    if (!status) throw invalid("statusId", "project_has_no_statuses");
    if (parsed.parentId) {
      assertValidParent(
        await findParentCandidate(db, ctx.workspaceId, parsed.parentId),
        project.id,
      );
    }
    const labels = await requireLabels(db, ctx, parsed.labelIds);
    await requireAssignee(db, ctx, parsed.assigneeId);

    const now = ctx.now().toISOString();
    const id = ctx.newId();
    await lockColumns(db, ctx.workspaceId, [status.id]);
    const last = (await columnTasks(db, ctx.workspaceId, status.id)).at(-1);
    await insertTask(db, ctx.workspaceId, {
      id,
      projectId: project.id,
      number: await nextTaskNumber(db, ctx.workspaceId, project.id),
      title: parsed.title,
      description: parsed.description,
      statusId: status.id,
      priority: parsed.priority,
      assigneeId: parsed.assigneeId ?? null,
      parentId: parsed.parentId ?? null,
      dueDate: parsed.dueDate ?? null,
      repeat: parsed.repeat ?? null,
      position: keyAfter(last?.position ?? null),
      createdBy: ctx.actorId,
      at: now,
      completedAt: status.category === "done" ? now : null,
    });
    await setTaskLabels(db, ctx.workspaceId, id, labels.ids);
    await insertActivity(db, ctx.workspaceId, [
      entry(ctx, id, { type: "task.created", title: parsed.title }, now),
    ]);
    return requireTask(db, ctx, id);
  });
}

/** Moves within a transaction that already holds the task's row lock. */
async function moveWithin(
  db: Db,
  ctx: ServiceContext,
  task: Task,
  input: { statusId: string; afterId?: string | null; beforeId?: string | null },
): Promise<void> {
  const from = await findStatus(db, ctx.workspaceId, task.statusId);
  const to = await requireStatus(db, ctx, task.projectId, input.statusId);
  if (!from) throw notFound(`status ${task.statusId}`);
  // Completing a repeating task adds the next one in the first status (S53-03); that column is
  // locked with the others, in the one global order, so moves never deadlock (ADR 0018).
  const repeats = task.repeat !== null && from.category !== "done" && to.category === "done";
  const first = repeats ? (await listStatuses(db, ctx.workspaceId, task.projectId))[0] : undefined;
  await lockColumns(db, ctx.workspaceId, [from.id, to.id, ...(first ? [first.id] : [])]);
  const siblings = await columnTasks(db, ctx.workspaceId, to.id, task.id);
  const { position, renumbered } = placeAmong(siblings, input);
  const at = ctx.now().toISOString();
  await placeTask(
    db,
    ctx.workspaceId,
    task.id,
    {
      statusId: to.id,
      position,
      completedAt: completedAtAfterMove({
        fromCategory: from.category,
        toCategory: to.category,
        completedAt: task.completedAt,
        now: at,
      }),
      at,
    },
    renumbered,
  );
  if (from.id !== to.id) {
    await insertActivity(db, ctx.workspaceId, [
      entry(
        ctx,
        task.id,
        {
          type: "task.moved",
          fromStatus: { id: from.id, name: from.name },
          toStatus: { id: to.id, name: to.name },
        },
        at,
      ),
    ]);
  }
  if (first) await addNextOccurrence(db, ctx, task, first, at);
}

/**
 * The next one of a repeating task that was just completed, in the first status, with its live
 * subtasks copied open (S53-03, S53-07).
 */
async function addNextOccurrence(
  db: Db,
  ctx: ServiceContext,
  task: Task,
  first: Status,
  at: string,
): Promise<void> {
  if (task.repeat === null) return;
  const repeat = task.repeat;
  const today = queryContext(ctx).today;
  const subtasks = await selectTasks(
    db,
    { projectId: task.projectId, parentId: task.id, sort: "board" },
    queryContext(ctx),
    { limit: SUBTASK_LIMIT, offset: 0 },
  );
  let last = (await columnTasks(db, ctx.workspaceId, first.id)).at(-1)?.position ?? null;
  const prefix = task.key.slice(0, task.key.lastIndexOf("-"));
  const copy = async (source: Task, parentId: string | null, dueDate: string | null) => {
    const id = ctx.newId();
    const number = await nextTaskNumber(db, ctx.workspaceId, task.projectId);
    last = keyAfter(last);
    await insertTask(db, ctx.workspaceId, {
      id,
      projectId: task.projectId,
      number,
      title: source.title,
      description: source.description,
      statusId: first.id,
      priority: source.priority,
      assigneeId: source.assigneeId,
      parentId,
      dueDate,
      repeat: source === task ? repeat : null,
      position: last,
      createdBy: ctx.actorId,
      at,
      completedAt: first.category === "done" ? at : null,
    });
    await setTaskLabels(
      db,
      ctx.workspaceId,
      id,
      source.labels.map((label) => label.id),
    );
    await insertActivity(db, ctx.workspaceId, [
      entry(ctx, id, { type: "task.created", title: source.title }, at),
    ]);
    return { id, key: `${prefix}-${number}` };
  };

  const dueDate = nextDueDate(repeat, task.dueDate, today);
  const next = await copy(task, task.parentId, dueDate);
  for (const subtask of subtasks) {
    await copy(subtask, next.id, subtask.dueDate && nextDueDate(repeat, subtask.dueDate, today));
  }
  await clearTaskRepeat(db, ctx.workspaceId, task.id);
  await insertActivity(db, ctx.workspaceId, [
    entry(ctx, task.id, { type: "task.repeated", next: { ...next, dueDate } }, at),
  ]);
}

export async function moveTask(
  ctx: ServiceContext,
  id: string,
  input: MoveTaskInput,
): Promise<Task> {
  const parsed = parseOrThrow(MoveTaskInputSchema, input);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const task = await requireTask(db, ctx, id, true);
    await requireWritableProject(db, ctx, task.projectId);
    await moveWithin(db, ctx, task, parsed);
    return requireTask(db, ctx, id);
  });
}

export async function updateTask(
  ctx: ServiceContext,
  id: string,
  input: UpdateTaskInput,
): Promise<Task> {
  const parsed = parseOrThrow(UpdateTaskInputSchema, input);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const original = await requireTask(db, ctx, id, true);
    await requireWritableProject(db, ctx, original.projectId);
    if (parsed.title !== undefined || parsed.description !== undefined) {
      assertTextVersion(original.textVersion, parsed.textVersion);
    }
    const labels = parsed.labelIds ? await requireLabels(db, ctx, parsed.labelIds) : undefined;
    if (parsed.assigneeId !== undefined) await requireAssignee(db, ctx, parsed.assigneeId);

    if (parsed.statusId !== undefined && parsed.statusId !== original.statusId) {
      await moveWithin(db, ctx, original, { statusId: parsed.statusId }); // to the end
    }
    const current = await requireTask(db, ctx, id);
    const next = {
      title: parsed.title ?? current.title,
      description: parsed.description ?? current.description,
      priority: parsed.priority ?? current.priority,
      assigneeId: parsed.assigneeId !== undefined ? parsed.assigneeId : current.assigneeId,
      dueDate: parsed.dueDate !== undefined ? parsed.dueDate : current.dueDate,
      repeat: parsed.repeat !== undefined ? parsed.repeat : current.repeat,
    };
    const currentLabelIds = current.labels.map((label) => label.id);
    const nextLabelIds = labels?.ids ?? currentLabelIds;

    const changes = diffFields(current, { ...current, ...next }, [
      "title",
      "priority",
      "assigneeId",
      "dueDate",
      "repeat",
    ]);
    const textChanged = next.title !== current.title || next.description !== current.description;
    if (next.description !== current.description) {
      // History never copies description text (size and privacy); it records the lengths.
      changes.description = { from: current.description.length, to: next.description.length };
    }
    if (nextLabelIds.join() !== currentLabelIds.join()) {
      const names = await labelNames(db, ctx.workspaceId, [...currentLabelIds, ...nextLabelIds]);
      const named = (ids: string[]) => ids.map((labelId) => names.get(labelId) ?? "");
      changes.labels = { from: named(currentLabelIds), to: named(nextLabelIds) };
    }
    if (Object.keys(changes).length === 0) return current;

    const now = ctx.now().toISOString();
    await updateTaskFields(db, ctx.workspaceId, id, {
      ...next,
      textVersion: textChanged ? current.textVersion + 1 : current.textVersion,
      at: now,
    });
    if (nextLabelIds.join() !== currentLabelIds.join()) {
      await setTaskLabels(db, ctx.workspaceId, id, nextLabelIds);
    }
    await insertActivity(db, ctx.workspaceId, [
      entry(ctx, id, { type: "task.updated", changes }, now),
    ]);
    return requireTask(db, ctx, id);
  });
}

export function setTaskLabelIds(
  ctx: ServiceContext,
  id: string,
  labelIds: string[],
): Promise<Task> {
  return updateTask(ctx, id, { labelIds });
}

/** Soft delete: the task and its subtasks leave every list but keep their numbers. */
export async function removeTask(ctx: ServiceContext, id: string): Promise<void> {
  await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const task = await requireTask(db, ctx, id, true);
    await requireWritableProject(db, ctx, task.projectId);
    const now = ctx.now().toISOString();
    await softDeleteTask(db, ctx.workspaceId, id, now);
    await insertActivity(db, ctx.workspaceId, [entry(ctx, id, { type: "task.deleted" }, now)]);
  });
}

/**
 * Undo of a delete: the task comes back with the subtasks that were deleted with it (same
 * moment). Subtasks deleted earlier on their own stay deleted.
 */
export async function restoreTask(ctx: ServiceContext, id: string): Promise<Task> {
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const found = isUuid(id) ? await findTaskIncludingDeleted(db, ctx.workspaceId, id) : undefined;
    if (!found) throw notFound(`task ${id}`);
    await requireWritableProject(db, ctx, found.projectId);
    if (found.deletedAt === null) return requireTask(db, ctx, id);
    const now = ctx.now().toISOString();
    await undoDelete(db, ctx.workspaceId, id, found.deletedAt, now);
    await insertActivity(db, ctx.workspaceId, [entry(ctx, id, { type: "task.restored" }, now)]);
    return requireTask(db, ctx, id);
  });
}

/** Newest first. */
export async function taskActivity(ctx: ServiceContext, id: string): Promise<Activity[]> {
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    await requireTask(db, ctx, id);
    return listActivity(db, ctx.workspaceId, id);
  });
}
