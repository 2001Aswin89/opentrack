import type { MessageKey } from "@/lib/i18n";
import { localIsoDate } from "@/shared/dates";
import { suggestProjectKey } from "@/shared/domain/project-key";
import { compareByPosition, freshKeys, keyAfter, keyBetween } from "@/shared/domain/ordering";
import { buildDefaultStatuses } from "@/shared/domain/statuses";
import {
  assertTextVersion,
  assertValidParent,
  completedAtAfterMove,
  diffFields,
  parseTaskKey,
} from "@/shared/domain/tasks";
import { AppError } from "@/shared/errors";
import type { IdGenerator } from "@/shared/ids";
import { DEFAULT_LABEL_COLOR, nextProjectColor } from "@/shared/palette";
import type { Activity, ActivityPayload } from "@/shared/schemas/activity";
import { CreateLabelInputSchema, type CreateLabelInput, type Label } from "@/shared/schemas/label";
import {
  CreateProjectInputSchema,
  type CreateProjectInput,
  type Project,
} from "@/shared/schemas/project";
import type { Status } from "@/shared/schemas/status";
import {
  CreateTaskInputSchema,
  MoveTaskInputSchema,
  TaskFilterSchema,
  UpdateTaskInputSchema,
  type Board,
  type CreateTaskInput,
  type MoveTaskInput,
  type Task,
  type TaskFilter,
  type UpdateTaskInput,
} from "@/shared/schemas/task";
import { parseOrThrow } from "@/shared/validation";

import type { Page, ProjectWithStatuses } from "../repositories";

import type { StoredTask } from "./local-data";
import type { LocalStore } from "./local-store";
import { compareTasks, matchesFilter, type QueryContext } from "./local-task-query";
import { createTaskView } from "./local-task-view";

/**
 * The in-browser data source's logic, as synchronous commands. Repositories wrap these in the
 * async interfaces the UI uses, and sample data is created through the same commands, so every
 * write follows the same rules (docs/LLD-frontend.md 3.2). Each command validates everything
 * before its first write, so a rejected command changes nothing.
 */

export type LocalCommandDeps = {
  store: LocalStore;
  clock: () => Date;
  newId: IdGenerator;
  translate: (key: MessageKey) => string;
  currentUserId: string;
};

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;
export const DEFAULT_BOARD_COLUMN_SIZE = 30;

const notFound = (what: string) => new AppError("not_found", `No ${what}`);

const invalid = (path: string, message: string) =>
  new AppError("validation_failed", `Invalid ${path}`, [{ path, message }]);

export function createLocalCommands(deps: LocalCommandDeps) {
  const { store, clock, newId, translate, currentUserId } = deps;
  const data = () => store.read();
  const timestamp = () => clock().toISOString();

  // ----- lookups and checks ----------------------------------------------------------------

  function findProject(idOrKey: string): Project | undefined {
    const key = idOrKey.toUpperCase();
    return data().projects.find((p) => p.id === idOrKey || p.key === key);
  }

  function requireProject(idOrKey: string): Project {
    const project = findProject(idOrKey);
    if (!project) throw notFound(`project ${idOrKey}`);
    return project;
  }

  function requireWritableProject(id: string): Project {
    const project = requireProject(id);
    if (project.archivedAt !== null) {
      throw new AppError("project_archived", `Project ${project.key} is archived`);
    }
    return project;
  }

  function statusesOf(projectId: string): Status[] {
    return data()
      .statuses.filter((s) => s.projectId === projectId)
      .sort(compareByPosition);
  }

  function requireStatus(projectId: string, statusId: string): Status {
    const status = data().statuses.find((s) => s.id === statusId && s.projectId === projectId);
    if (!status) throw invalid("statusId", "not_in_project");
    return status;
  }

  function requireTask(id: string): StoredTask {
    const task = data().tasks.find((t) => t.id === id && t.deletedAt === null);
    if (!task) throw notFound(`task ${id}`);
    return task;
  }

  function requireLabels(labelIds: readonly string[]): Label[] {
    const labels = data().labels;
    return labelIds.map((id) => {
      const label = labels.find((l) => l.id === id);
      if (!label) throw invalid("labelIds", "unknown_label");
      return label;
    });
  }

  /** The demo has one user; the server checks workspace membership instead. */
  function requireAssignee(assigneeId: string | null | undefined): void {
    if (assigneeId && assigneeId !== currentUserId) throw invalid("assigneeId", "not_a_member");
  }

  function columnTasks(statusId: string, excludeId?: string): StoredTask[] {
    return data()
      .tasks.filter((t) => t.statusId === statusId && t.deletedAt === null && t.id !== excludeId)
      .sort(compareByPosition);
  }

  const toTask = (stored: StoredTask): Task => createTaskView(data())(stored);

  function activityEntry(taskId: string, payload: ActivityPayload, at: string): Activity {
    return { id: newId(), taskId, actorId: currentUserId, payload, createdAt: at };
  }

  function queryTasks(filter: TaskFilter): StoredTask[] {
    const ctx: QueryContext = {
      today: localIsoDate(clock()),
      currentUserId,
      statusPositions: new Map(data().statuses.map((s) => [s.id, s.position])),
    };
    return data()
      .tasks.filter((t) => matchesFilter(t, filter, ctx))
      .sort(compareTasks(filter.sort, filter.dir, ctx));
  }

  /** Offset cursors; the server uses keyset cursors, and both are opaque to the UI. */
  function page<T>(items: T[], cursor: string | undefined, limit: number): Page<T> {
    const offset = cursor === undefined ? 0 : Number(cursor);
    if (!Number.isInteger(offset) || offset < 0) throw invalid("cursor", "invalid_cursor");
    const end = offset + Math.min(Math.max(limit, 1), MAX_PAGE_SIZE);
    return { data: items.slice(offset, end), nextCursor: end < items.length ? String(end) : null };
  }

  // ----- projects --------------------------------------------------------------------------

  function listProjects(options?: { archived?: boolean }): Page<Project> {
    const archived = options?.archived ?? false;
    const projects = data()
      .projects.filter((p) => (p.archivedAt !== null) === archived)
      .sort((a, b) => a.name.localeCompare(b.name));
    return { data: structuredClone(projects), nextCursor: null };
  }

  function getProject(idOrKey: string): ProjectWithStatuses {
    const project = requireProject(idOrKey);
    return structuredClone({ ...project, statuses: statusesOf(project.id) });
  }

  function createProject(input: CreateProjectInput): Project {
    const parsed = parseOrThrow(CreateProjectInputSchema, input);
    const existing = data().projects;
    const keys = existing.map((p) => p.key);
    const key = parsed.key ?? suggestProjectKey(parsed.name, keys);
    if (keys.includes(key)) {
      throw new AppError("key_taken", `Key ${key} is already used`, [
        { path: "key", message: "key_taken" },
      ]);
    }

    const now = timestamp();
    const project: Project = {
      id: newId(),
      key,
      name: parsed.name,
      description: parsed.description,
      color: parsed.color ?? nextProjectColor(existing.map((p) => p.color)),
      archivedAt: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    const statuses = buildDefaultStatuses({ projectId: project.id, newId, translate });
    store.update((d) => ({
      ...d,
      projects: [...d.projects, project],
      statuses: [...d.statuses, ...statuses],
    }));
    return structuredClone(project);
  }

  function board(
    projectIdOrKey: string,
    filter: Omit<TaskFilter, "projectId"> = {},
    perColumn = DEFAULT_BOARD_COLUMN_SIZE,
  ): Board {
    const project = requireProject(projectIdOrKey);
    const view = createTaskView(data());
    return {
      columns: statusesOf(project.id).map((status) => {
        const tasks = queryTasks({
          ...filter,
          projectId: project.id,
          statusId: status.id,
          sort: "board",
        });
        const first = page(tasks, undefined, perColumn);
        return {
          statusId: status.id,
          count: tasks.length,
          tasks: first.data.map(view),
          nextCursor: first.nextCursor,
        };
      }),
    };
  }

  // ----- tasks -----------------------------------------------------------------------------

  function listTasks(
    filter: TaskFilter,
    options?: { cursor?: string; limit?: number },
  ): Page<Task> {
    const parsed = parseOrThrow(TaskFilterSchema, filter);
    requireProject(parsed.projectId);
    const result = page(queryTasks(parsed), options?.cursor, options?.limit ?? DEFAULT_PAGE_SIZE);
    return { data: result.data.map(createTaskView(data())), nextCursor: result.nextCursor };
  }

  function getTask(id: string): Task {
    return toTask(requireTask(id));
  }

  function getTaskByKey(key: string): Task {
    const parsed = parseTaskKey(key);
    const project = parsed ? findProject(parsed.projectKey) : undefined;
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
      : statusesOf(project.id)[0];
    if (!status) throw invalid("statusId", "project_has_no_statuses");
    if (parsed.parentId) {
      assertValidParent(
        data().tasks.find((t) => t.id === parsed.parentId),
        project.id,
      );
    }
    requireLabels(parsed.labelIds);
    requireAssignee(parsed.assigneeId);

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
      position: keyAfter(columnTasks(status.id).at(-1)?.position ?? null),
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

  function moveTask(id: string, input: MoveTaskInput): Task {
    const parsed = parseOrThrow(MoveTaskInputSchema, input);
    const task = requireTask(id);
    requireWritableProject(task.projectId);
    const from = requireStatus(task.projectId, task.statusId);
    const to = requireStatus(task.projectId, parsed.statusId);

    // Place the task by its neighbours' ids; a neighbour that has moved meanwhile is ignored.
    const column = columnTasks(to.id, task.id);
    const afterIndex = parsed.afterId ? column.findIndex((t) => t.id === parsed.afterId) : -1;
    const beforeIndex = parsed.beforeId ? column.findIndex((t) => t.id === parsed.beforeId) : -1;
    const slot = afterIndex >= 0 ? afterIndex + 1 : beforeIndex >= 0 ? beforeIndex : column.length;

    let keys = column.map((t) => t.position);
    let position = keyBetween(keys[slot - 1] ?? null, keys[slot] ?? null);
    if (position === null) {
      // Neighbours share a key: renormalise the column, as the server does.
      keys = freshKeys(column.length);
      position = keyBetween(keys[slot - 1] ?? null, keys[slot] ?? null);
    }
    if (position === null) throw new AppError("internal_error", "Could not order the task");
    const newPosition = position;
    const renumbered = new Map(column.map((t, i) => [t.id, keys[i] ?? t.position]));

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
    store.update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => {
        if (t.id === task.id) {
          return { ...t, statusId: to.id, position: newPosition, completedAt, updatedAt: now };
        }
        const key = renumbered.get(t.id);
        return key !== undefined && key !== t.position ? { ...t, position: key } : t;
      }),
      activity: [...d.activity, ...moved],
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
    if (parsed.assigneeId !== undefined) requireAssignee(parsed.assigneeId);

    if (parsed.statusId !== undefined && parsed.statusId !== original.statusId) {
      moveTask(id, { statusId: parsed.statusId }); // to the end of the new column
    }

    const current = requireTask(id);
    const next: StoredTask = {
      ...current,
      title: parsed.title ?? current.title,
      description: parsed.description ?? current.description,
      priority: parsed.priority ?? current.priority,
      assigneeId: parsed.assigneeId !== undefined ? parsed.assigneeId : current.assigneeId,
      dueDate: parsed.dueDate !== undefined ? parsed.dueDate : current.dueDate,
      labelIds: parsed.labelIds ? [...new Set(parsed.labelIds)] : current.labelIds,
    };

    const changes = diffFields(current, next, ["title", "priority", "assigneeId", "dueDate"]);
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

  /** Newest first. */
  function taskActivity(id: string): Activity[] {
    requireTask(id);
    const entries = data()
      .activity.filter((a) => a.taskId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    return structuredClone(entries);
  }

  // ----- labels ----------------------------------------------------------------------------

  function listLabels(): Label[] {
    const labels = [...data().labels].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
    return structuredClone(labels);
  }

  /** Label names are unique per workspace, ignoring case. */
  function createLabel(input: CreateLabelInput): Label {
    const parsed = parseOrThrow(CreateLabelInputSchema, input);
    const wanted = parsed.name.toLocaleLowerCase();
    if (data().labels.some((l) => l.name.toLocaleLowerCase() === wanted)) {
      throw new AppError("label_exists", `Label ${parsed.name} exists`, [
        { path: "name", message: "label_exists" },
      ]);
    }
    const label: Label = {
      id: newId(),
      name: parsed.name,
      color: parsed.color ?? DEFAULT_LABEL_COLOR,
      version: 1,
    };
    store.update((d) => ({ ...d, labels: [...d.labels, label] }));
    return structuredClone(label);
  }

  return {
    listProjects,
    getProject,
    createProject,
    board,
    listTasks,
    getTask,
    getTaskByKey,
    createTask,
    updateTask,
    moveTask,
    removeTask,
    setTaskLabels: (id: string, labelIds: string[]) => updateTask(id, { labelIds }),
    taskActivity,
    listLabels,
    createLabel,
  };
}

export type LocalCommands = ReturnType<typeof createLocalCommands>;
