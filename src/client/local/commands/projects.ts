import { suggestProjectKey } from "@/shared/domain/project-key";
import { buildDefaultStatuses } from "@/shared/domain/statuses";
import { AppError } from "@/shared/errors";
import { nextProjectColor } from "@/shared/palette";
import {
  CreateProjectInputSchema,
  UpdateProjectInputSchema,
  type CreateProjectInput,
  type Project,
  type ProjectCounts,
  type ProjectListItem,
  type UpdateProjectInput,
} from "@/shared/schemas/project";
import type { Board, TaskFilter } from "@/shared/schemas/task";
import { parseOrThrow } from "@/shared/validation";

import type { Page, ProjectWithStatuses } from "../../repositories";
import { createTaskView } from "../local-task-view";

import { DEFAULT_BOARD_COLUMN_SIZE, type CommandContext } from "./context";

export function createProjectCommands(ctx: CommandContext) {
  const { data, store, newId, translate, timestamp, requireProject, statusesOf } = ctx;

  /** Top-level tasks, and those not in a done status, per project; one pass over the tasks. */
  function countTasks(): Map<string, ProjectCounts> {
    const current = data();
    const done = new Set(current.statuses.filter((s) => s.category === "done").map((s) => s.id));
    const counts = new Map<string, ProjectCounts>();
    for (const task of current.tasks) {
      if (task.deletedAt !== null || task.parentId !== null) continue;
      const entry = counts.get(task.projectId) ?? { taskCount: 0, openTaskCount: 0 };
      entry.taskCount += 1;
      if (!done.has(task.statusId)) entry.openTaskCount += 1;
      counts.set(task.projectId, entry);
    }
    return counts;
  }

  function listProjects(options?: {
    archived?: boolean;
    includeCounts?: boolean;
  }): Page<ProjectListItem> {
    const archived = options?.archived ?? false;
    const projects = data()
      .projects.filter((p) => (p.archivedAt !== null) === archived)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!options?.includeCounts) return { data: structuredClone(projects), nextCursor: null };
    const counts = countTasks();
    return {
      data: projects.map((p) => ({
        ...structuredClone(p),
        ...(counts.get(p.id) ?? { taskCount: 0, openTaskCount: 0 }),
      })),
      nextCursor: null,
    };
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

  function replaceProject(next: Project): Project {
    store.update((d) => ({
      ...d,
      projects: d.projects.map((p) => (p.id === next.id ? next : p)),
    }));
    return structuredClone(next);
  }

  /** Name, description and colour; rejected when based on an older version. */
  function updateProject(id: string, input: UpdateProjectInput): Project {
    const parsed = parseOrThrow(UpdateProjectInputSchema, input);
    const project = ctx.requireWritableProject(id);
    if (parsed.version !== project.version) {
      throw new AppError(
        "version_conflict",
        `Expected project version ${project.version}, got ${parsed.version}`,
      );
    }
    return replaceProject({
      ...project,
      name: parsed.name ?? project.name,
      description: parsed.description ?? project.description,
      color: parsed.color ?? project.color,
      version: project.version + 1,
      updatedAt: timestamp(),
    });
  }

  /** Archiving hides the project and makes it read-only; it never deletes anything. */
  function setProjectArchived(id: string, archived: boolean): Project {
    const project = requireProject(id);
    if ((project.archivedAt !== null) === archived) return structuredClone(project);
    const now = timestamp();
    return replaceProject({
      ...project,
      archivedAt: archived ? now : null,
      version: project.version + 1,
      updatedAt: now,
    });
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
        const tasks = ctx.queryTasks({
          ...filter,
          projectId: project.id,
          statusId: status.id,
          sort: "board",
        });
        const first = ctx.page(tasks, undefined, perColumn);
        return {
          statusId: status.id,
          count: tasks.length,
          tasks: first.data.map(view),
          nextCursor: first.nextCursor,
        };
      }),
    };
  }

  return { listProjects, getProject, createProject, updateProject, setProjectArchived, board };
}
