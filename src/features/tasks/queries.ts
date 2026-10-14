"use client";

import { useQuery } from "@tanstack/react-query";

import { useRepositories } from "@/client/provider";
import { qk } from "@/client/query";

export function useBoard(projectId: string) {
  const { projects } = useRepositories();
  return useQuery({ queryKey: qk.board(projectId), queryFn: () => projects.board(projectId) });
}
