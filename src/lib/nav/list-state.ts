import { parseTaskKey } from "@/shared/domain/tasks";
import { TASK_SORTS, type TaskSort } from "@/shared/schemas/task";

import type { SearchInit } from "./routes";

/**
 * List view state kept in the URL (LLD-frontend 5.1), so it survives a reload and can be shared:
 * `sort`, `dir`, `collapsed` (status ids) and `task` (the open task's key). Invalid values are
 * dropped silently; defaults are left out of the URL.
 */

export type SortDirection = "asc" | "desc";

export type ListState = {
  sort: TaskSort;
  dir: SortDirection | undefined;
  collapsed: string[];
  task: string | undefined;
};

export const DEFAULT_SORT: TaskSort = "board";

const isSort = (value: string | null): value is TaskSort =>
  (TASK_SORTS as readonly (string | null)[]).includes(value);

export function parseListState(search: URLSearchParams): ListState {
  const sort = search.get("sort");
  const dir = search.get("dir");
  const task = search.get("task");
  const parsedTask = task ? parseTaskKey(task) : null;
  return {
    sort: isSort(sort) ? sort : DEFAULT_SORT,
    dir: dir === "asc" || dir === "desc" ? dir : undefined,
    collapsed: (search.get("collapsed") ?? "").split(",").filter(Boolean),
    task: parsedTask ? `${parsedTask.projectKey}-${parsedTask.number}` : undefined,
  };
}

/** The search parameters for a state; defaults and empty values are omitted. */
export function listStateToSearch(state: ListState): SearchInit {
  return {
    sort: state.sort === DEFAULT_SORT ? undefined : state.sort,
    dir: state.dir,
    collapsed: state.collapsed.length > 0 ? state.collapsed.join(",") : undefined,
    task: state.task,
  };
}
