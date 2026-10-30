import { keyAfter, keysAfter, placeAmong } from "@/shared/domain/ordering";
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

import { insertActivity } from "../data/queries/activity";
import {
  deleteStatus as removeStatus,
  findStatus,
  insertStatuses,
  lastLivePosition,
  listStatuses,
  moveTasksToStatus,
  setStatusPositions,
  syncCompletion,
  tasksOfStatus,
  updateStatus as writeStatus,
} from "../data/queries/statuses";
import { withWorkspaceTx, type Db } from "../data/tx";

import { invalid, isUniqueViolation, notFound, type ServiceContext } from "./context";
import { requireWritableProject } from "./project.service";

/** Statuses (LLD-backend 4.5). Each change takes the project's row lock first. */

const STATUS_NAME_CONSTRAINT = "status_workspace_id_project_id_name_key";

const nameTaken = (name: string) =>
  new AppError("status_name_taken", `Status ${name} exists`, [
    { path: "name", message: "status_name_taken" },
  ]);

/** The status, with its project locked and writable. */
async function lockStatus(db: Db, ctx: ServiceContext, id: string) {
  const status = await findStatus(db, ctx.workspaceId, id);
  if (!status) throw notFound(`status ${id}`);
  const project = await requireWritableProject(db, ctx, status.projectId, true);
  // The project lock may have waited for another change: read the status again.
  const current = await findStatus(db, ctx.workspaceId, id);
  if (!current) throw notFound(`status ${id}`);
  return { status: current, project };
}

/** Appended to the project's statuses; names are unique within a project. */
export async function createStatus(
  ctx: ServiceContext,
  projectId: string,
  input: CreateStatusInput,
): Promise<Status> {
  const parsed = parseOrThrow(CreateStatusInputSchema, input);
  try {
    return await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
      const project = await requireWritableProject(db, ctx, projectId, true);
      const existing = await listStatuses(db, ctx.workspaceId, project.id);
      if (existing.length >= MAX_STATUSES_PER_PROJECT) throw invalid("statuses", "too_many");
      const status: Status = {
        id: ctx.newId(),
        projectId: project.id,
        name: parsed.name,
        category: parsed.category,
        position: keyAfter(existing.at(-1)?.position ?? null),
        version: 1,
      };
      await insertStatuses(db, ctx.workspaceId, [status], ctx.now().toISOString());
      return status;
    });
  } catch (error) {
    if (isUniqueViolation(error, STATUS_NAME_CONSTRAINT)) throw nameTaken(parsed.name);
    throw error;
  }
}

/** Place the status after `afterId` or before `beforeId`, like a task move. */
export async function reorderStatus(
  ctx: ServiceContext,
  id: string,
  input: ReorderStatusInput,
): Promise<Status[]> {
  const parsed = parseOrThrow(ReorderStatusInputSchema, input);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const { status } = await lockStatus(db, ctx, id);
    const siblings = (await listStatuses(db, ctx.workspaceId, status.projectId)).filter(
      (s) => s.id !== id,
    );
    const { position, renumbered } = placeAmong(siblings, parsed);
    const positions = new Map(renumbered);
    positions.set(id, position);
    await setStatusPositions(db, ctx.workspaceId, positions, ctx.now().toISOString());
    return listStatuses(db, ctx.workspaceId, status.projectId);
  });
}

/** Rename or change category; tasks in the status become done or not done to match. */
export async function updateStatus(
  ctx: ServiceContext,
  id: string,
  input: UpdateStatusInput,
): Promise<Status> {
  const parsed = parseOrThrow(UpdateStatusInputSchema, input);
  try {
    return await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
      const { status } = await lockStatus(db, ctx, id);
      if (parsed.version !== status.version) {
        throw new AppError(
          "version_conflict",
          `Expected status version ${status.version}, got ${parsed.version}`,
        );
      }
      const at = ctx.now().toISOString();
      const next = await writeStatus(
        db,
        ctx.workspaceId,
        {
          ...status,
          name: parsed.name ?? status.name,
          category: parsed.category ?? status.category,
        },
        parsed.version,
        at,
      );
      if (!next) {
        throw new AppError("version_conflict", `Status ${id} changed`);
      }
      if (next.category !== status.category) {
        await syncCompletion(db, ctx.workspaceId, id, next.category === "done", at);
      }
      return next;
    });
  } catch (error) {
    if (isUniqueViolation(error, STATUS_NAME_CONSTRAINT)) throw nameTaken(parsed.name ?? "");
    throw error;
  }
}

/**
 * Moves every task of the status, deleted ones too (they still point at it), to the end of
 * `moveTasksTo` in their order, records the move in each live task's history, then deletes the
 * status. A project keeps at least one status.
 */
export async function deleteStatus(
  ctx: ServiceContext,
  id: string,
  input: DeleteStatusInput,
): Promise<void> {
  const parsed = parseOrThrow(DeleteStatusInputSchema, input);
  await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const { status, project } = await lockStatus(db, ctx, id);
    const statuses = await listStatuses(db, ctx.workspaceId, project.id);
    if (statuses.length <= 1) {
      throw new AppError("last_status", `Project ${project.key} needs a status`);
    }
    if (parsed.moveTasksTo === id) throw invalid("moveTasksTo", "same_status");
    const target = statuses.find((s) => s.id === parsed.moveTasksTo);
    if (!target) throw invalid("statusId", "not_in_project");

    const moving = await tasksOfStatus(db, ctx.workspaceId, id);
    const live = moving.filter((task) => task.live);
    if (live.length > MAX_TASKS_MOVED_ON_DELETE) {
      throw new AppError("too_many_tasks", `Status ${status.name} has ${live.length} tasks`);
    }
    const at = ctx.now().toISOString();
    const keys = keysAfter(await lastLivePosition(db, ctx.workspaceId, target.id), moving.length);
    const positions = new Map(
      moving.map((task, index) => [task.id, keys[index] ?? keyAfter(null)]),
    );
    await moveTasksToStatus(
      db,
      ctx.workspaceId,
      target.id,
      positions,
      { from: status.category, to: target.category },
      at,
    );
    const history: Activity[] = live.map((task) => ({
      id: ctx.newId(),
      taskId: task.id,
      actorId: ctx.actorId,
      payload: {
        type: "task.moved",
        fromStatus: { id: status.id, name: status.name },
        toStatus: { id: target.id, name: target.name },
        reason: "status_deleted",
      },
      createdAt: at,
    }));
    await insertActivity(db, ctx.workspaceId, history);
    await removeStatus(db, ctx.workspaceId, id);
  });
}
