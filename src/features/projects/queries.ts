"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useRepositories } from "@/client/provider";
import { qk } from "@/client/query";
import type { CreateProjectInput } from "@/shared/schemas/project";

export function useProjects() {
  const { projects } = useRepositories();
  return useQuery({ queryKey: qk.projects(), queryFn: () => projects.list() });
}

export function useProject(key: string) {
  const { projects } = useRepositories();
  return useQuery({ queryKey: qk.project(key), queryFn: () => projects.get(key) });
}

export function useCreateProject() {
  const { projects } = useRepositories();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) => projects.create(input),
    onSuccess: (project) => {
      queryClient.setQueryData(qk.project(project.key), project);
      return queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}
