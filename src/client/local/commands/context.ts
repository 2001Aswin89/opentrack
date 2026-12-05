import type { MessageKey } from "@/lib/i18n";
import { clampPageSize, parseOffsetCursor } from "@/shared/pagination";
import { localIsoDate } from "@/shared/dates";
import { compareByPosition } from "@/shared/domain/ordering";
import { AppError } from "@/shared/errors";
import type { IdGenerator } from "@/shared/ids";
import type { Activity, ActivityPayload } from "@/shared/schemas/activity";
import type { Label } from "@/shared/schemas/label";
import type { Project } from "@/shared/schemas/project";
import type { Status } from "@/shared/schemas/status";
import type { Task, TaskFilter } from "@/shared/schemas/task";

import type { Page } from "../../repositories";
import type { StoredTask } from "../local-data";
import type { LocalStore } from "../local-store";
import { compareTasks, matchesFilter, type QueryContext } from "../local-task-query";
import { createTaskView } from "../local-task-view";

/** What every command needs: the store, injected clock and ids, and shared lookups and checks. */

export type LocalCommandDeps = {
  store: LocalStore;
  clock: () => Date;
  newId: IdGenerator;
  translate: (key: MessageKey) => string;
  currentUserId: string;
};

export { DEFAULT_BOARD_COLUMN_SIZE, DEFAULT_PAGE_SIZE } from "@/shared/pagination";

export const notFound = (what: string) => new AppError("not_found", `No ${what}`);

export const invalid = (path: string, message: string) =>
  new AppError("validation_failed", `Invalid ${path}`, [{ path, message }]);

export function createCommandContext(deps: LocalCommandDeps) {
  const { store, clock, newId, currentUserId } = deps;
  const data = () => store.read();
  const timestamp = () => clock().toISOString();

  function findProject(idOrKey: string): Project | undefined {
    const key = idOrKey.toUpperCase();
    return data().projects.find((p) => p.id === idOrKey || p.key === key);
  }

  function requireProject(idOrKey: string): Project {
    const project = findProject(idOrKey);
    if (!project) throw notFound(`project ${idOrKey}`);
    return project;
  }

  /** Archived projects are read-only (LLD-backend 4.3). */
  function requireWritableProject(idOrKey: string): Project {
    const project = requireProject(idOrKey);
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
      projectKeys: new Map(data().projects.map((p) => [p.id, p.key])),
    };
    return data()
      .tasks.filter((t) => matchesFilter(t, filter, ctx))
      .sort(compareTasks(filter.sort, filter.dir, ctx));
  }

  /** Offset cursors; the server uses keyset cursors, and both are opaque to the UI. */
  function page<T>(items: T[], cursor: string | undefined, limit: number): Page<T> {
    const offset = parseOffsetCursor(cursor);
    if (offset === null) throw new AppError("bad_request", "Invalid cursor");
    const end = offset + clampPageSize(limit);
    return { data: items.slice(offset, end), nextCursor: end < items.length ? String(end) : null };
  }

  return {
    ...deps,
    data,
    timestamp,
    findProject,
    requireProject,
    requireWritableProject,
    statusesOf,
    requireStatus,
    requireTask,
    requireLabels,
    requireAssignee,
    columnTasks,
    toTask,
    activityEntry,
    queryTasks,
    page,
  };
}

export type CommandContext = ReturnType<typeof createCommandContext>;
