import { compareByPosition, keyAfter, keysAfter, placeAmong } from "@/shared/domain/ordering";
import { completedAtAfterMove } from "@/shared/domain/tasks";
import { AppError } from "@/shared/errors";
import type { Activity } from "@/shared/schemas/activity";
import {
  CreateStatusInputSchema,
  DeleteStatusInputSchema,
  MAX_STATUSES_PER_PROJECT,
  MAX_TASKS_MOVED_ON_DELETE,
  ReorderStatusInputSchema,
  UpdateStatusInputSchema,
  type CreateStatusInput,
  type DeleteStatusInput,
  type ReorderStatusInput,
  type Status,
  type UpdateStatusInput,
} from "@/shared/schemas/status";
import { parseOrThrow } from "@/shared/validation";

import { invalid, notFound, type CommandContext } from "./context";

/** Adding, ordering, renaming, recategorising and deleting statuses (LLD-backend 4.5). */
export function createStatusCommands(ctx: CommandContext) {
  const { data, store, newId, statusesOf, timestamp } = ctx;

  function requireStatusById(id: string): Status {
    const status = data().statuses.find((s) => s.id === id);
    if (!status) throw notFound(`status ${id}`);
    return status;
  }

  /** Appended to the project's statuses; names are unique within a project. */
  function createStatus(projectId: string, input: CreateStatusInput): Status {
    const parsed = parseOrThrow(CreateStatusInputSchema, input);
    const project = ctx.requireWritableProject(projectId);
    const existing = statusesOf(project.id);
    if (existing.length >= MAX_STATUSES_PER_PROJECT) throw invalid("statuses", "too_many");
    if (existing.some((s) => s.name === parsed.name)) {
      throw new AppError("status_name_taken", `Status ${parsed.name} exists`, [
        { path: "name", message: "status_name_taken" },
      ]);
    }
    const status: Status = {
      id: newId(),
      projectId: project.id,
      name: parsed.name,
      category: parsed.category,
      position: keyAfter(existing.at(-1)?.position ?? null),
      version: 1,
    };
    store.update((d) => ({ ...d, statuses: [...d.statuses, status] }));
    return structuredClone(status);
  }

  function reorderStatus(id: string, input: ReorderStatusInput): Status[] {
    const parsed = parseOrThrow(ReorderStatusInputSchema, input);
    const status = requireStatusById(id);
    ctx.requireWritableProject(status.projectId);
    const siblings = statusesOf(status.projectId).filter((s) => s.id !== id);
    const { position, renumbered } = placeAmong(siblings, parsed);
    store.update((d) => ({
      ...d,
      statuses: d.statuses.map((s) => {
        if (s.id === id) return { ...s, position, version: s.version + 1 };
        const key = renumbered.get(s.id);
        return key === undefined ? s : { ...s, position: key, version: s.version + 1 };
      }),
    }));
    return structuredClone(statusesOf(status.projectId));
  }

  function assertNameFree(projectId: string, name: string, exceptId?: string) {
    if (statusesOf(projectId).some((s) => s.id !== exceptId && s.name === name)) {
      throw new AppError("status_name_taken", `Status ${name} exists`, [
        { path: "name", message: "status_name_taken" },
      ]);
    }
  }

  /** Rename or change category; tasks in the status become done or not done to match. */
  function updateStatus(id: string, input: UpdateStatusInput): Status {
    const parsed = parseOrThrow(UpdateStatusInputSchema, input);
    const status = requireStatusById(id);
    ctx.requireWritableProject(status.projectId);
    if (parsed.version !== status.version) {
      throw new AppError(
        "version_conflict",
        `Expected status version ${status.version}, got ${parsed.version}`,
      );
    }
    if (parsed.name !== undefined) assertNameFree(status.projectId, parsed.name, id);
    const category = parsed.category ?? status.category;
    const next: Status = {
      ...status,
      name: parsed.name ?? status.name,
      category,
      version: status.version + 1,
    };
    const now = timestamp();
    store.update((d) => ({
      ...d,
      statuses: d.statuses.map((s) => (s.id === id ? next : s)),
      tasks:
        category === status.category
          ? d.tasks
          : d.tasks.map((t) =>
              t.statusId === id
                ? {
                    ...t,
                    completedAt: completedAtAfterMove({
                      fromCategory: status.category,
                      toCategory: category,
                      completedAt: t.completedAt,
                      now,
                    }),
                  }
                : t,
            ),
    }));
    return structuredClone(next);
  }

  /**
   * Moves every task of the status, deleted ones too (they still point at it), to the end of
   * `moveTasksTo` in their order, records the move in each live task's history, then deletes the
   * status. A project keeps at least one status.
   */
  function deleteStatus(id: string, input: DeleteStatusInput): void {
    const parsed = parseOrThrow(DeleteStatusInputSchema, input);
    const status = requireStatusById(id);
    const project = ctx.requireWritableProject(status.projectId);
    if (statusesOf(project.id).length <= 1) {
      throw new AppError("last_status", `Project ${project.key} needs a status`);
    }
    if (parsed.moveTasksTo === id) throw invalid("moveTasksTo", "same_status");
    const target = ctx.requireStatus(project.id, parsed.moveTasksTo);
    const moving = data()
      .tasks.filter((t) => t.statusId === id)
      .sort(compareByPosition);
    const live = moving.filter((t) => t.deletedAt === null);
    if (live.length > MAX_TASKS_MOVED_ON_DELETE) {
      throw new AppError("too_many_tasks", `Status ${status.name} has ${live.length} tasks`);
    }
    const keys = keysAfter(ctx.columnTasks(target.id).at(-1)?.position ?? null, moving.length);
    const placed = new Map(moving.map((t, i) => [t.id, keys[i] ?? keyAfter(null)]));
    const now = timestamp();
    const history: Activity[] = live.map((t) =>
      ctx.activityEntry(
        t.id,
        {
          type: "task.moved",
          fromStatus: { id: status.id, name: status.name },
          toStatus: { id: target.id, name: target.name },
          reason: "status_deleted",
        },
        now,
      ),
    );
    store.update((d) => ({
      ...d,
      statuses: d.statuses.filter((s) => s.id !== id),
      tasks: d.tasks.map((t) => {
        const position = placed.get(t.id);
        if (position === undefined) return t;
        return {
          ...t,
          statusId: target.id,
          position,
          completedAt: completedAtAfterMove({
            fromCategory: status.category,
            toCategory: target.category,
            completedAt: t.completedAt,
            now,
          }),
          updatedAt: t.deletedAt === null ? now : t.updatedAt,
        };
      }),
      activity: [...d.activity, ...history],
    }));
  }

  return { createStatus, reorderStatus, updateStatus, deleteStatus };
}
