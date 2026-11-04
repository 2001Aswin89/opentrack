import { addDays, localIsoDate } from "@/shared/dates";
import { keyAfter, placeAmong } from "@/shared/domain/ordering";
import { nextDueDate } from "@/shared/domain/repeat";
import {
  assertTextVersion,
  assertValidParent,
  completedAtAfterMove,
  diffFields,
  parseTaskKey,
  taskKey,
} from "@/shared/domain/tasks";
import type { Activity } from "@/shared/schemas/activity";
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

import type { Page } from "../../repositories";
import type { StoredTask } from "../local-data";
import { createTaskView } from "../local-task-view";

import { DEFAULT_PAGE_SIZE, invalid, notFound, type CommandContext } from "./context";

export function createTaskCommands(ctx: CommandContext) {
  const { data, store, newId, timestamp, toTask, activityEntry } = ctx;
  const { requireTask, requireStatus, requireWritableProject, requireLabels } = ctx;

  function listTasks(
    filter: TaskFilter,
    options?: { cursor?: string; limit?: number },
  ): Page<Task> {
    const parsed = parseOrThrow(TaskFilterSchema, filter);
    ctx.requireProject(parsed.projectId);
    const result = ctx.page(
      ctx.queryTasks(parsed),
      options?.cursor,
      options?.limit ?? DEFAULT_PAGE_SIZE,
    );
    return { data: result.data.map(createTaskView(data())), nextCursor: result.nextCursor };
  }

  function countTasks(filter: TaskFilter, by: TaskCountGroup): TaskCounts {
    const parsed = parseOrThrow(TaskFilterSchema, filter);
    ctx.requireProject(parsed.projectId);
    const counts: TaskCounts = {};
    for (const task of ctx.queryTasks(parsed)) {
      const key = by === "status" ? task.statusId : String(task.priority);
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }

  /** Open tasks due by today + days in active projects, by date, project key and number (S50-01). */
  function upcomingTasks(query: UpcomingQuery): Task[] {
    const { today, days } = parseOrThrow(UpcomingQuerySchema, query);
    const last = addDays(today, days);
    const projects = new Map(
      data()
        .projects.filter((project) => project.archivedAt === null)
        .map((project) => [project.id, project.key]),
    );
    return data()
      .tasks.filter(
        (task) =>
          task.deletedAt === null &&
          task.completedAt === null &&
          task.dueDate !== null &&
          task.dueDate <= last &&
          projects.has(task.projectId),
      )
      .sort(
        (a, b) =>
          (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
          (projects.get(a.projectId) ?? "").localeCompare(projects.get(b.projectId) ?? "") ||
          a.number - b.number,
      )
      .slice(0, UPCOMING_LIMIT)
      .map(createTaskView(data()));
  }

  function getTask(id: string): Task {
    return toTask(requireTask(id));
  }

  function getTaskByKey(key: string): Task {
    const parsed = parseTaskKey(key);
    const project = parsed ? ctx.findProject(parsed.projectKey) : undefined;
    const task = data().tasks.find(
      (t) => t.projectId === project?.id && t.number === parsed?.number && t.deletedAt === null,
    );
    if (!task) throw notFound(`task ${key}`);
    return toTask(task);
  }

  function createTask(input: CreateTaskInput): Task {
    const parsed = parseOrThrow(CreateTaskInputSchema, input);
    const project = requireWritableProject(parsed.projectId);
    const status = parsed.statusId
      ? requireStatus(project.id, parsed.statusId)
      : ctx.statusesOf(project.id)[0];
    if (!status) throw invalid("statusId", "project_has_no_statuses");
    if (parsed.parentId) {
      assertValidParent(
        data().tasks.find((t) => t.id === parsed.parentId),
        project.id,
      );
    }
    requireLabels(parsed.labelIds);
    ctx.requireAssignee(parsed.assigneeId);

    // Numbers are never reused, even after a delete (the deleted task keeps its number).
    const number =
      data()
        .tasks.filter((t) => t.projectId === project.id)
        .reduce((max, t) => Math.max(max, t.number), 0) + 1;
    const now = timestamp();
    const stored: StoredTask = {
      id: newId(),
      projectId: project.id,
      number,
      title: parsed.title,
      description: parsed.description,
      statusId: status.id,
      priority: parsed.priority,
      assigneeId: parsed.assigneeId ?? null,
      parentId: parsed.parentId ?? null,
      dueDate: parsed.dueDate ?? null,
      repeat: parsed.repeat ?? null,
      position: keyAfter(ctx.columnTasks(status.id).at(-1)?.position ?? null),
      labelIds: [...new Set(parsed.labelIds)],
      textVersion: 1,
      createdAt: now,
      updatedAt: now,
      completedAt: status.category === "done" ? now : null,
      deletedAt: null,
    };
    store.update((d) => ({
      ...d,
      tasks: [...d.tasks, stored],
      activity: [
        ...d.activity,
        activityEntry(stored.id, { type: "task.created", title: stored.title }, now),
      ],
    }));
    return toTask(stored);
  }

  /**
   * The next one of a repeating task being completed, in the project's first status, with the
   * repeat handed over to it and its live subtasks copied open (S53-03, S53-07); null when
   * nothing repeats.
   */
  function nextOccurrence(task: StoredTask, completing: boolean, now: string) {
    const repeat = task.repeat ?? null;
    const first = ctx.statusesOf(task.projectId)[0];
    if (!completing || repeat === null || !first) return null;
    const today = localIsoDate(ctx.clock());
    let number = data()
      .tasks.filter((t) => t.projectId === task.projectId)
      .reduce((max, t) => Math.max(max, t.number), 0);
    let position = ctx.columnTasks(first.id).at(-1)?.position ?? null;
    const copy = (source: StoredTask, parentId: string | null, dueDate: string | null) => {
      number += 1;
      position = keyAfter(position);
      const stored: StoredTask = {
        id: newId(),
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
        position,
        labelIds: [...source.labelIds],
        textVersion: 1,
        createdAt: now,
        updatedAt: now,
        completedAt: first.category === "done" ? now : null,
        deletedAt: null,
      };
      return stored;
    };

    const dueDate = nextDueDate(repeat, task.dueDate, today);
    const next = copy(task, task.parentId, dueDate);
    // In board order, as the subtask list shows them and the server reads them.
    const subtasks = ctx
      .queryTasks({ projectId: task.projectId, parentId: task.id, sort: "board" })
      .map((sub) => copy(sub, next.id, sub.dueDate && nextDueDate(repeat, sub.dueDate, today)));
    const key = taskKey(ctx.requireProject(task.projectId).key, next.number);
    return {
      tasks: [next, ...subtasks],
      entries: [
        ...[next, ...subtasks].map((t) =>
          activityEntry(t.id, { type: "task.created", title: t.title }, now),
        ),
        activityEntry(task.id, { type: "task.repeated", next: { id: next.id, key, dueDate } }, now),
      ],
    };
  }

  function moveTask(id: string, input: MoveTaskInput): Task {
    const parsed = parseOrThrow(MoveTaskInputSchema, input);
    const task = requireTask(id);
    requireWritableProject(task.projectId);
    const from = requireStatus(task.projectId, task.statusId);
    const to = requireStatus(task.projectId, parsed.statusId);
    const { position, renumbered } = placeAmong(ctx.columnTasks(to.id, task.id), parsed);

    const now = timestamp();
    const completedAt = completedAtAfterMove({
      fromCategory: from.category,
      toCategory: to.category,
      completedAt: task.completedAt,
      now,
    });
    const moved =
      from.id === to.id
        ? []
        : [
            activityEntry(
              task.id,
              {
                type: "task.moved",
                fromStatus: { id: from.id, name: from.name },
                toStatus: { id: to.id, name: to.name },
              },
              now,
            ),
          ];
    const next = nextOccurrence(task, from.category !== "done" && to.category === "done", now);
    store.update((d) => ({
      ...d,
      tasks: [
        ...d.tasks.map((t) => {
          if (t.id === task.id) {
            const repeat = next ? null : (t.repeat ?? null);
            return { ...t, statusId: to.id, position, completedAt, updatedAt: now, repeat };
          }
          const key = renumbered.get(t.id);
          return key === undefined ? t : { ...t, position: key };
        }),
        ...(next?.tasks ?? []),
      ],
      activity: [...d.activity, ...moved, ...(next?.entries ?? [])],
    }));
    return getTask(task.id);
  }

  function updateTask(id: string, input: UpdateTaskInput): Task {
    const parsed = parseOrThrow(UpdateTaskInputSchema, input);
    const original = requireTask(id);
    requireWritableProject(original.projectId);
    const editsText = parsed.title !== undefined || parsed.description !== undefined;
    if (editsText) assertTextVersion(original.textVersion, parsed.textVersion);
    if (parsed.labelIds) requireLabels(parsed.labelIds);
    if (parsed.assigneeId !== undefined) ctx.requireAssignee(parsed.assigneeId);

    if (parsed.statusId !== undefined && parsed.statusId !== original.statusId) {
      moveTask(id, { statusId: parsed.statusId }); // to the end of the new column
    }

    const stored = requireTask(id);
    // Data saved before repeating tasks has no repeat; it does not repeat (S53).
    const current: StoredTask = { ...stored, repeat: stored.repeat ?? null };
    const next: StoredTask = {
      ...current,
      repeat: parsed.repeat !== undefined ? parsed.repeat : current.repeat,
      title: parsed.title ?? current.title,
      description: parsed.description ?? current.description,
      priority: parsed.priority ?? current.priority,
      assigneeId: parsed.assigneeId !== undefined ? parsed.assigneeId : current.assigneeId,
      dueDate: parsed.dueDate !== undefined ? parsed.dueDate : current.dueDate,
      labelIds: parsed.labelIds ? [...new Set(parsed.labelIds)] : current.labelIds,
    };

    const changes = diffFields(current, next, [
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
    if (next.labelIds.join() !== current.labelIds.join()) {
      const names = (ids: string[]) => requireLabels(ids).map((l) => l.name);
      changes.labels = { from: names(current.labelIds), to: names(next.labelIds) };
    }
    if (Object.keys(changes).length === 0) return toTask(current);

    const now = timestamp();
    const updated: StoredTask = {
      ...next,
      textVersion: textChanged ? current.textVersion + 1 : current.textVersion,
      updatedAt: now,
    };
    store.update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? updated : t)),
      activity: [...d.activity, activityEntry(id, { type: "task.updated", changes }, now)],
    }));
    return toTask(updated);
  }

  /** Soft delete: the task and its subtasks leave every list but keep their numbers. */
  function removeTask(id: string): void {
    const task = requireTask(id);
    requireWritableProject(task.projectId);
    const now = timestamp();
    store.update((d) => ({
      ...d,
      tasks: d.tasks.map((t) =>
        (t.id === task.id || t.parentId === task.id) && t.deletedAt === null
          ? { ...t, deletedAt: now, updatedAt: now }
          : t,
      ),
      activity: [...d.activity, activityEntry(task.id, { type: "task.deleted" }, now)],
    }));
  }

  /**
   * Undo of a delete: the task comes back with the subtasks that were deleted with it (same
   * moment), in their places. Subtasks deleted earlier on their own stay deleted.
   */
  function restoreTask(id: string): Task {
    const task = data().tasks.find((t) => t.id === id);
    if (!task) throw notFound(`task ${id}`);
    requireWritableProject(task.projectId);
    if (task.deletedAt === null) return toTask(task);
    const deletedAt = task.deletedAt;
    const now = timestamp();
    store.update((d) => ({
      ...d,
      tasks: d.tasks.map((t) =>
        (t.id === id || t.parentId === id) && t.deletedAt === deletedAt
          ? { ...t, deletedAt: null, updatedAt: now }
          : t,
      ),
      activity: [...d.activity, activityEntry(id, { type: "task.restored" }, now)],
    }));
    return getTask(id);
  }

  /** Newest first. */
  function taskActivity(id: string): Activity[] {
    requireTask(id);
    const entries = data()
      .activity.filter((a) => a.taskId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    return structuredClone(entries);
  }

  return {
    listTasks,
    countTasks,
    upcomingTasks,
    getTask,
    getTaskByKey,
    createTask,
    updateTask,
    moveTask,
    removeTask,
    setTaskLabels: (id: string, labelIds: string[]) => updateTask(id, { labelIds }),
    restoreTask,
    taskActivity,
  };
}
