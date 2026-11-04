"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { useRepositories } from "@/client/provider";
import { qk, TASK_QUERY_ROOTS } from "@/client/query";
import type { CreateLabelInput, UpdateLabelInput } from "@/shared/schemas/label";
import {
  UPCOMING_DEFAULT_DAYS,
  type CreateTaskInput,
  type MoveTaskInput,
  type TaskCountGroup,
  type TaskFilter,
  type UpdateTaskInput,
} from "@/shared/schemas/task";

/** Rows per page in the list (LLD-frontend 4.3). */
export const LIST_PAGE_SIZE = 50;
/**
 * The list's first page per group is smaller: it is all that shows before scrolling, and its
 * size decides how soon a long list appears (docs/PERFORMANCE.md).
 */
export const LIST_FIRST_PAGE_SIZE = 25;

export type BoardFilter = Omit<TaskFilter, "projectId" | "statusId" | "sort" | "dir">;

/** Column counts and first tasks; the previous result stays on screen while a new filter loads. */
export function useBoard(projectId: string, filter: BoardFilter = {}) {
  const { projects } = useRepositories();
  return useQuery({
    queryKey: qk.board(projectId, filter),
    queryFn: () => projects.board(projectId, filter),
    placeholderData: keepPreviousData,
  });
}

/** Matching tasks per status or priority, for list group headers (S11-06). */
export function useTaskCounts(filter: TaskFilter, by: TaskCountGroup, enabled: boolean) {
  const { tasks } = useRepositories();
  return useQuery({
    queryKey: qk.taskCounts(filter, by),
    queryFn: () => tasks.counts(filter, by),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** One group of the list, loaded a page at a time. */
export function useStatusTasks(filter: TaskFilter, enabled: boolean) {
  const { tasks } = useRepositories();
  return useInfiniteQuery({
    queryKey: qk.tasks(filter),
    queryFn: ({ pageParam }) =>
      tasks.list(filter, {
        cursor: pageParam,
        limit: pageParam ? LIST_PAGE_SIZE : LIST_FIRST_PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useTask(key: string, enabled = true) {
  const { tasks } = useRepositories();
  return useQuery({ queryKey: qk.task(key), queryFn: () => tasks.getByKey(key), enabled });
}

/** Subtasks are few; they load in one page, ordered like the board. */
export function useSubtasks(projectId: string, parentId: string) {
  const { tasks } = useRepositories();
  const filter = { projectId, parentId };
  return useQuery({
    queryKey: qk.tasks(filter),
    queryFn: async () => (await tasks.list(filter, { limit: 200 })).data,
  });
}

export function useTaskActivity(taskId: string, enabled: boolean) {
  const { tasks } = useRepositories();
  return useQuery({
    queryKey: qk.activity(taskId),
    queryFn: () => tasks.activity(taskId),
    enabled,
  });
}

export function useLabels(options: { counts?: boolean } = {}) {
  const { labels } = useRepositories();
  const counts = options.counts ?? false;
  return useQuery({
    queryKey: qk.labels(counts),
    queryFn: () => labels.list({ includeCounts: counts }),
  });
}

/** Open tasks due in the next `days` across every project, overdue ones included (S50-04). */
export function useUpcomingTasks(today: string, days: number = UPCOMING_DEFAULT_DAYS) {
  const { tasks } = useRepositories();
  return useQuery({
    queryKey: qk.upcoming(today, days),
    queryFn: () => tasks.upcoming({ today, days }),
  });
}

function refreshTasks(queryClient: QueryClient) {
  return Promise.all(
    TASK_QUERY_ROOTS.map((root) => queryClient.invalidateQueries({ queryKey: [root] })),
  );
}

export function useUpdateTask() {
  const { tasks } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTaskInput }) => tasks.update(id, input),
    onSettled: () => refreshTasks(queryClient),
  });
}

export function useMoveTask() {
  const { tasks } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: MoveTaskInput }) => tasks.move(id, input),
    onSettled: () => refreshTasks(queryClient),
  });
}

export function useCreateTask() {
  const { tasks } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTaskInput) => tasks.create(input),
    onSettled: () => refreshTasks(queryClient),
  });
}

export function useRemoveTask() {
  const { tasks } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => tasks.remove(id),
    onSettled: () => refreshTasks(queryClient),
  });
}

export function useRestoreTask() {
  const { tasks } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => tasks.restore(id),
    onSettled: () => refreshTasks(queryClient),
  });
}

export function useCreateLabel() {
  const { labels } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateLabelInput) => labels.create(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [qk.labels()[0]] }),
  });
}

/** Rename or recolour a label; tasks show it, so they refresh too (S18-02, S18-03). */
export function useUpdateLabel() {
  const { labels } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateLabelInput }) =>
      labels.update(id, input),
    onSettled: () => refreshTasks(queryClient),
  });
}

/** Delete a label and take it off every task (S18-04). */
export function useDeleteLabel() {
  const { labels } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => labels.remove(id),
    onSettled: () => refreshTasks(queryClient),
  });
}
