import { addDays } from "@/shared/dates";
import { compareKeys } from "@/shared/domain/ordering";
import { parseTaskReference } from "@/shared/domain/task-reference";
import { defaultSortDirection } from "@/shared/domain/tasks";
import type { TaskFilter, TaskSort } from "@/shared/schemas/task";

import type { StoredTask } from "./local-data";

/**
 * Filtering and sorting for the in-browser store, mirroring the server's task queries
 * (docs/LLD-backend.md 4.4). Pure functions, so both can be checked against the same cases.
 */

export type QueryContext = {
  /** The viewer's local date, "YYYY-MM-DD". */
  today: string;
  currentUserId: string;
  /** Position key of every status, for board order. */
  statusPositions: ReadonlyMap<string, string>;
  /** Every project's key by id, for searches that name a task by its key (S48-01). */
  projectKeys: ReadonlyMap<string, string>;
};

const DAYS_IN_WEEK_FILTER = 6;

function matchesDue(task: StoredTask, due: TaskFilter["due"], today: string): boolean {
  switch (due) {
    case undefined:
      return true;
    case "none":
      return task.dueDate === null;
    case "today":
      return task.dueDate === today;
    case "week":
      return (
        task.dueDate !== null &&
        task.dueDate >= today &&
        task.dueDate <= addDays(today, DAYS_IN_WEEK_FILTER)
      );
    case "overdue":
      return task.dueDate !== null && task.dueDate < today && task.completedAt === null;
  }
}

function matchesAssignee(task: StoredTask, assignee: string | undefined, me: string): boolean {
  if (assignee === undefined) return true;
  if (assignee === "none") return task.assigneeId === null;
  return task.assigneeId === (assignee === "me" ? me : assignee);
}

/** Labels match when the task has any of the selected labels. */
/** The words in the title or description, or the task named by its key or number (S48-01). */
function matchesSearch(task: StoredTask, q: string, ctx: QueryContext): boolean {
  const text = `${task.title}\n${task.description}`.toLocaleLowerCase();
  if (text.includes(q.toLocaleLowerCase())) return true;
  const reference = parseTaskReference(q);
  return (
    reference !== null &&
    task.number === reference.number &&
    (reference.key === null || reference.key === ctx.projectKeys.get(task.projectId))
  );
}

export function matchesFilter(task: StoredTask, filter: TaskFilter, ctx: QueryContext): boolean {
  if (task.deletedAt !== null || task.projectId !== filter.projectId) return false;
  if (filter.statusId && task.statusId !== filter.statusId) return false;
  if (filter.statusIds?.length && !filter.statusIds.includes(task.statusId)) return false;

  const parent = filter.parentId ?? "none";
  if (parent === "none" ? task.parentId !== null : task.parentId !== parent) return false;

  if (filter.priority?.length && !filter.priority.includes(task.priority)) return false;
  if (filter.labelId?.length && !filter.labelId.some((id) => task.labelIds.includes(id))) {
    return false;
  }
  if (!matchesAssignee(task, filter.assigneeId, ctx.currentUserId)) return false;
  if (!matchesDue(task, filter.due, filter.today ?? ctx.today)) return false;

  const q = filter.q?.trim();
  if (q && !matchesSearch(task, q, ctx)) return false;

  return true;
}

export function compareTasks(
  sort: TaskSort = "board",
  dir: "asc" | "desc" = defaultSortDirection(sort),
  ctx: Pick<QueryContext, "statusPositions">,
): (a: StoredTask, b: StoredTask) => number {
  const sign = dir === "asc" ? 1 : -1;

  const boardOrder = (a: StoredTask, b: StoredTask) =>
    compareKeys(
      ctx.statusPositions.get(a.statusId) ?? "",
      ctx.statusPositions.get(b.statusId) ?? "",
    ) ||
    compareKeys(a.position, b.position) ||
    compareKeys(a.id, b.id);

  switch (sort) {
    case "board":
      return boardOrder;
    case "updated":
      return (a, b) => sign * compareKeys(a.updatedAt, b.updatedAt) || boardOrder(a, b);
    case "created":
      return (a, b) => sign * compareKeys(a.createdAt, b.createdAt) || boardOrder(a, b);
    case "priority":
      return (a, b) => sign * (a.priority - b.priority) || boardOrder(a, b);
    case "due":
      // Tasks without a due date always come last.
      return (a, b) => {
        if (a.dueDate === b.dueDate) return boardOrder(a, b);
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return sign * compareKeys(a.dueDate, b.dueDate);
      };
  }
}
