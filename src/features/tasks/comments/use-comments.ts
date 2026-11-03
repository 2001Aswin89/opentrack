"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { useRepositories } from "@/client/provider";
import { qk } from "@/client/query";
import type { CommentInput } from "@/shared/schemas/comment";

/** A task's comments, oldest first, one page at a time (LLD-frontend 3.3). */
export function useComments(taskId: string) {
  const { comments } = useRepositories();
  return useInfiniteQuery({
    queryKey: qk.comments(taskId),
    queryFn: ({ pageParam }) => comments.list(taskId, { cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Writing, changing and deleting comments; each refreshes the task's comments when done. */
export function useCommentActions(taskId: string) {
  const { comments } = useRepositories();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: qk.comments(taskId) });
  return {
    create: useMutation({
      mutationFn: (input: CommentInput) => comments.create(taskId, input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: string; body: string }) => comments.update(id, { body }),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => comments.remove(id),
      onSuccess: refresh,
    }),
  };
}
