import type { ProjectWithStatuses } from "@/client/repositories";
import { clampPageSize, DEFAULT_BOARD_COLUMN_SIZE } from "@/shared/pagination";
import { TaskFilterSchema, type Board, type TaskFilter } from "@/shared/schemas/task";
import { suggestProjectKey } from "@/shared/domain/project-key";
import { buildDefaultStatuses } from "@/shared/domain/statuses";
import { AppError } from "@/shared/errors";
import { nextProjectColor } from "@/shared/palette";
import {
  CreateProjectInputSchema,
  UpdateProjectInputSchema,
  type CreateProjectInput,
  type Project,
  type ProjectListItem,
  type UpdateProjectInput,
} from "@/shared/schemas/project";
import { parseOrThrow } from "@/shared/validation";

import {
  findProject,
  insertProject,
  listProjects as selectProjects,
  projectCounts,
  projectKeysAndColors,
  updateProject as writeProject,
} from "../data/queries/projects";
import { insertStatuses, listStatuses } from "../data/queries/statuses";
import { countBy, listTasks as selectTasks } from "../data/queries/tasks";
import { withWorkspaceTx, type Db } from "../data/tx";

import { isUniqueViolation, isUuid, notFound, queryContext, type ServiceContext } from "./context";

/** Projects (LLD-backend 4.3). */

const PROJECT_KEY_CONSTRAINT = "project_workspace_id_key_key";

/** A project by id or key, or `not_found`. */
async function requireProject(
  db: Db,
  ctx: ServiceContext,
  idOrKey: string,
  lock = false,
): Promise<Project> {
  const project = await findProject(
    db,
    ctx.workspaceId,
    isUuid(idOrKey) ? { id: idOrKey } : { key: idOrKey },
    lock,
  );
  if (!project) throw notFound(`project ${idOrKey}`);
  return project;
}

/** Archived projects are read-only (LLD-backend 4.3). */
export async function requireWritableProject(
  db: Db,
  ctx: ServiceContext,
  idOrKey: string,
  lock = false,
): Promise<Project> {
  const project = await requireProject(db, ctx, idOrKey, lock);
  if (project.archivedAt !== null) {
    throw new AppError("project_archived", `Project ${project.key} is archived`);
  }
  return project;
}

export async function listProjects(
  ctx: ServiceContext,
  options?: { archived?: boolean; includeCounts?: boolean },
): Promise<ProjectListItem[]> {
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const projects = await selectProjects(db, ctx.workspaceId, options?.archived ?? false);
    if (!options?.includeCounts) return projects;
    const counts = await projectCounts(db, ctx.workspaceId);
    return projects.map((project) => ({
      ...project,
      ...(counts.get(project.id) ?? { taskCount: 0, openTaskCount: 0 }),
    }));
  });
}

export async function getProject(
  ctx: ServiceContext,
  idOrKey: string,
): Promise<ProjectWithStatuses> {
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const project = await requireProject(db, ctx, idOrKey);
    return { ...project, statuses: await listStatuses(db, ctx.workspaceId, project.id) };
  });
}

export async function createProject(
  ctx: ServiceContext,
  input: CreateProjectInput,
): Promise<Project> {
  const parsed = parseOrThrow(CreateProjectInputSchema, input);
  try {
    return await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
      // Projects are made one at a time per workspace: a key and a colour are chosen by looking
      // at the others, so two requests at once would choose the same (S22-06). Rare enough that
      // waiting a moment costs nothing.
      await db.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [
        `project-create:${ctx.workspaceId}`,
      ]);
      const existing = await projectKeysAndColors(db, ctx.workspaceId);
      const key = parsed.key ?? suggestProjectKey(parsed.name, existing.keys);
      if (existing.keys.includes(key)) throw keyTaken(key);
      const now = ctx.now().toISOString();
      const project: Project = {
        id: ctx.newId(),
        key,
        name: parsed.name,
        description: parsed.description,
        color: parsed.color ?? nextProjectColor(existing.colors as Project["color"][]),
        archivedAt: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      await insertProject(db, ctx.workspaceId, project);
      await insertStatuses(
        db,
        ctx.workspaceId,
        buildDefaultStatuses({ projectId: project.id, newId: ctx.newId, translate: ctx.translate }),
        now,
      );
      return project;
    });
  } catch (error) {
    // The lock settles races between requests; the constraint still guards anything that writes
    // projects some other way.
    if (isUniqueViolation(error, PROJECT_KEY_CONSTRAINT)) throw keyTaken(parsed.key ?? "");
    throw error;
  }
}

const keyTaken = (key: string) =>
  new AppError("key_taken", `Key ${key} is already used`, [{ path: "key", message: "key_taken" }]);

/** Name, description and colour; rejected when based on an older version. */
export async function updateProject(
  ctx: ServiceContext,
  id: string,
  input: UpdateProjectInput,
): Promise<Project> {
  const parsed = parseOrThrow(UpdateProjectInputSchema, input);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const project = await requireWritableProject(db, ctx, id, true);
    if (parsed.version !== project.version) throw versionConflict(project.version, parsed.version);
    const next = await writeProject(
      db,
      ctx.workspaceId,
      {
        ...project,
        name: parsed.name ?? project.name,
        description: parsed.description ?? project.description,
        color: parsed.color ?? project.color,
        updatedAt: ctx.now().toISOString(),
      },
      parsed.version,
    );
    if (!next) throw versionConflict(project.version, parsed.version);
    return next;
  });
}

/** Archiving hides the project and makes it read-only; it never deletes anything. */
export async function setProjectArchived(
  ctx: ServiceContext,
  id: string,
  archived: boolean,
): Promise<Project> {
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const project = await requireProject(db, ctx, id, true);
    if ((project.archivedAt !== null) === archived) return project;
    const now = ctx.now().toISOString();
    const next = await writeProject(
      db,
      ctx.workspaceId,
      { ...project, archivedAt: archived ? now : null, updatedAt: now },
      project.version,
    );
    if (!next) throw versionConflict(project.version, project.version);
    return next;
  });
}

const versionConflict = (stored: number, given: number) =>
  new AppError("version_conflict", `Expected project version ${stored}, got ${given}`);

/**
 * Every status column with its count and first tasks, under the filter (LLD-backend 4.4, R31).
 * The columns follow the statuses' order; each holds up to `perColumn` tasks in board order.
 */
export async function board(
  ctx: ServiceContext,
  projectIdOrKey: string,
  filter: Omit<TaskFilter, "projectId"> = {},
  perColumn = DEFAULT_BOARD_COLUMN_SIZE,
): Promise<Board> {
  const limit = clampPageSize(perColumn);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const project = await requireProject(db, ctx, projectIdOrKey);
    const statuses = await listStatuses(db, ctx.workspaceId, project.id);
    const query = queryContext(ctx);
    const inProject = parseOrThrow(TaskFilterSchema, { ...filter, projectId: project.id });
    const counts = await countBy(db, inProject, query, "status");
    const columns = [];
    for (const status of statuses) {
      // One more than a page, to know whether "Show more" has anything behind it.
      const found = await selectTasks(
        db,
        { ...inProject, statusId: status.id, sort: "board" },
        query,
        { limit: limit + 1, offset: 0 },
      );
      columns.push({
        statusId: status.id,
        count: counts[status.id] ?? 0,
        tasks: found.slice(0, limit),
        nextCursor: found.length > limit ? String(limit) : null,
      });
    }
    return { columns };
  });
}
