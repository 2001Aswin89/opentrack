import { AppError } from "../errors";
import type { StatusCategory } from "../schemas/status";
import type { TaskSort } from "../schemas/task";

/**
 * Task rules shared by the server services and the in-browser store (HLD section 4.2, rule 4).
 */

/** The order a sort uses unless the caller names one (LLD-backend 4.4). */
export function defaultSortDirection(sort: TaskSort): "asc" | "desc" {
  return sort === "board" || sort === "due" ? "asc" : "desc";
}

/** "WEB" + 12 -> "WEB-12". */
export function taskKey(projectKey: string, number: number): string {
  return `${projectKey}-${number}`;
}

/** "web-12" -> { projectKey: "WEB", number: 12 }; null when it is not a task key. */
export function parseTaskKey(value: string): { projectKey: string; number: number } | null {
  const match = /^([A-Za-z][A-Za-z0-9]{1,9})-([1-9][0-9]*)$/.exec(value.trim());
  if (!match?.[1] || !match[2]) return null;
  return { projectKey: match[1].toUpperCase(), number: Number(match[2]) };
}

/**
 * completedAt after a status change: set when the task enters a "done" status, cleared when it
 * leaves one, unchanged otherwise.
 */
export function completedAtAfterMove(options: {
  fromCategory: StatusCategory;
  toCategory: StatusCategory;
  completedAt: string | null;
  now: string;
}): string | null {
  const { fromCategory, toCategory, completedAt, now } = options;
  if (toCategory === "done") return fromCategory === "done" ? completedAt : now;
  return null;
}

type ParentCandidate = {
  id: string;
  projectId: string;
  parentId: string | null;
  deletedAt: string | null;
};

/** Subtasks: same project, parent not deleted, and only one level deep (LLD-backend 4.4). */
export function assertValidParent(parent: ParentCandidate | undefined, projectId: string): void {
  if (!parent || parent.deletedAt !== null) {
    throw new AppError("validation_failed", "Parent task not found", [
      { path: "parentId", message: "not_found" },
    ]);
  }
  if (parent.projectId !== projectId) {
    throw new AppError("validation_failed", "Parent task is in another project", [
      { path: "parentId", message: "other_project" },
    ]);
  }
  if (parent.parentId !== null) {
    throw new AppError("validation_failed", "Subtasks cannot have subtasks", [
      { path: "parentId", message: "too_deep" },
    ]);
  }
}

/** Text edits must be based on the current textVersion (HLD section 6, R2). */
export function assertTextVersion(current: number, provided: number | undefined): void {
  if (provided !== current) {
    throw new AppError("version_conflict", `Expected text version ${current}, got ${provided}`);
  }
}

/** Field-level changes for the activity log; only fields that really changed. */
export function diffFields<T extends Record<string, unknown>>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): Record<string, { from: unknown; to: unknown }> {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of fields) {
    if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) {
      changes[field] = { from: before[field], to: after[field] };
    }
  }
  return changes;
}
