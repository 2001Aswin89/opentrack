import { parseTaskKey } from "@/shared/domain/tasks";
import {
  DUE_FILTERS,
  PRIORITIES,
  TASK_SEARCH_MAX_LENGTH,
  TASK_SORTS,
  type DueFilter,
  type Priority,
  type TaskFilter,
  type TaskSort,
} from "@/shared/schemas/task";

import type { SearchInit } from "./routes";

/**
 * List view state kept in the URL (LLD-frontend 5.1), so it survives a reload and can be shared:
 * filters (`q`, `status`, `priority`, `label`, `due`), `sort`, `dir`, `group`, `collapsed` (group
 * ids) and `task` (the open task's key). Invalid values are dropped silently; defaults are left out.
 */

export type SortDirection = "asc" | "desc";

/** How the list groups its tasks (LLD-frontend 4.3); by assignee waits for members (M2.5). */
export const LIST_GROUPS = ["status", "priority", "none"] as const;
export type ListGroup = (typeof LIST_GROUPS)[number];
export const DEFAULT_GROUP: ListGroup = "status";

export type ListFilters = {
  q: string;
  status: string[];
  priority: Priority[];
  label: string[];
  due: DueFilter | undefined;
};

export type ListState = ListFilters & {
  sort: TaskSort;
  dir: SortDirection | undefined;
  group: ListGroup;
  collapsed: string[];
  task: string | undefined;
};

export const DEFAULT_SORT: TaskSort = "board";

export const NO_FILTERS: ListFilters = {
  q: "",
  status: [],
  priority: [],
  label: [],
  due: undefined,
};

const isSort = (value: string | null): value is TaskSort =>
  (TASK_SORTS as readonly (string | null)[]).includes(value);
const isGroup = (value: string | null): value is ListGroup =>
  (LIST_GROUPS as readonly (string | null)[]).includes(value);
const isDue = (value: string | null): value is DueFilter =>
  (DUE_FILTERS as readonly (string | null)[]).includes(value);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const list = (search: URLSearchParams, name: string) => [
  ...new Set((search.get(name) ?? "").split(",").filter(Boolean)),
];

export function parseListState(search: URLSearchParams): ListState {
  const sort = search.get("sort");
  const dir = search.get("dir");
  const task = search.get("task");
  const due = search.get("due");
  const group = search.get("group");
  const parsedTask = task ? parseTaskKey(task) : null;
  return {
    q: (search.get("q") ?? "").slice(0, TASK_SEARCH_MAX_LENGTH),
    status: list(search, "status").filter((id) => UUID.test(id)),
    priority: list(search, "priority")
      .map(Number)
      .filter((p): p is Priority => (PRIORITIES as readonly number[]).includes(p)),
    label: list(search, "label").filter((id) => UUID.test(id)),
    due: isDue(due) ? due : undefined,
    sort: isSort(sort) ? sort : DEFAULT_SORT,
    dir: dir === "asc" || dir === "desc" ? dir : undefined,
    group: isGroup(group) ? group : DEFAULT_GROUP,
    collapsed: list(search, "collapsed"),
    task: parsedTask ? `${parsedTask.projectKey}-${parsedTask.number}` : undefined,
  };
}

const joined = (values: readonly (string | number)[]) =>
  values.length > 0 ? values.join(",") : undefined;

/** The search parameters for a state; defaults and empty values are omitted. */
export function listStateToSearch(state: ListState): SearchInit {
  return {
    q: state.q.trim() || undefined,
    status: joined(state.status),
    priority: joined(state.priority),
    label: joined(state.label),
    due: state.due,
    sort: state.sort === DEFAULT_SORT ? undefined : state.sort,
    dir: state.dir,
    group: state.group === DEFAULT_GROUP ? undefined : state.group,
    collapsed: joined(state.collapsed),
    task: state.task,
  };
}

export function hasFilters(state: ListFilters): boolean {
  return (
    state.q.trim() !== "" ||
    state.status.length > 0 ||
    state.priority.length > 0 ||
    state.label.length > 0 ||
    state.due !== undefined
  );
}

/**
 * The repository filter for the list's state. Grouped by status, the status filter is not part of
 * it (it only chooses which groups appear); grouped otherwise, it is (`statusIds`). `today` is the
 * viewer's date, so "overdue" never depends on the server's time zone (LLD-backend 4.4).
 */
export function toTaskFilter(
  state: ListState,
  projectId: string,
  today: string,
): Omit<TaskFilter, "statusId"> {
  return {
    projectId,
    q: state.q.trim() || undefined,
    statusIds: state.group !== "status" && state.status.length > 0 ? state.status : undefined,
    priority: state.priority.length > 0 ? state.priority : undefined,
    labelId: state.label.length > 0 ? state.label : undefined,
    due: state.due,
    today: state.due ? today : undefined,
    sort: state.sort,
    dir: state.dir,
  };
}
