import { QueryClient } from "@tanstack/react-query";

import { isAppError } from "@/shared/errors";

/** Query keys, defined once (docs/LLD-frontend.md 3.3). */
export const qk = {
  projects: (archived = false, counts = false) => ["projects", { archived, counts }] as const,
  project: (key: string) => ["project", key.toUpperCase()] as const,
  board: (projectId: string, filter: Record<string, unknown> = {}) =>
    ["board", projectId, filter] as const,
  task: (key: string) => ["task", key.toUpperCase()] as const,
  /** One page sequence of tasks, e.g. a status group in the list. */
  tasks: (filter: Record<string, unknown>) => ["tasks", filter] as const,
  /** Matching tasks per status or priority (list group headers). */
  taskCounts: (filter: Record<string, unknown>, by: string) =>
    ["tasks", "counts", by, filter] as const,
  /** A few tasks matching a search (the command palette); refreshed with the other task queries. */
  taskSearch: (filter: Record<string, unknown>) => ["tasks", "search", filter] as const,
  /** What is due across every project, for the viewer's day (Upcoming). */
  upcoming: (today: string, days: number) => ["tasks", "upcoming", today, days] as const,
  activity: (taskId: string) => ["activity", taskId] as const,
  /** A task's comments, oldest first, page by page. */
  comments: (taskId: string) => ["comments", taskId] as const,
  /** Labels, with how many tasks use each when `counts` (the labels manager). */
  labels: (counts = false) => ["labels", { counts }] as const,
  /** The workspace's people (S61-07). */
  members: () => ["members"] as const,
  /** Pending invite links (S61-02); on the server only. */
  invitations: () => ["invitations"] as const,
};

/** Everything that shows tasks or counts them; refreshed after any task change. */
export const TASK_QUERY_ROOTS = [
  "tasks",
  "task",
  "board",
  "activity",
  "projects",
  "labels",
] as const;

const LIST_STALE_TIME_MS = 30_000;
const MAX_RETRIES = 2;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: LIST_STALE_TIME_MS,
        // Known application errors (not found, validation...) never succeed on retry.
        retry: (failureCount, error) => !isAppError(error) && failureCount < MAX_RETRIES,
      },
      mutations: { retry: false },
    },
  });
}
