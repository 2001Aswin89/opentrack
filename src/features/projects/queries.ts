"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useRepositories } from "@/client/provider";
import { qk, TASK_QUERY_ROOTS } from "@/client/query";
import { createProjectFromTemplate } from "@/client/templates";
import { t } from "@/lib/i18n";
import type { CreateProjectInput, Project, UpdateProjectInput } from "@/shared/schemas/project";
import type {
  CreateStatusInput,
  DeleteStatusInput,
  ReorderStatusInput,
  UpdateStatusInput,
} from "@/shared/schemas/status";
import type { ProjectTemplate } from "@/shared/templates";

/** The sidebar list: no counts (R31). */
export function useProjects() {
  const { projects } = useRepositories();
  return useQuery({ queryKey: qk.projects(), queryFn: () => projects.list() });
}

/** The project index: active or archived, with task counts. */
export function useProjectIndex(archived: boolean) {
  const { projects } = useRepositories();
  return useQuery({
    queryKey: qk.projects(archived, true),
    queryFn: () => projects.list({ archived, includeCounts: true }),
  });
}

export function useProject(key: string) {
  const { projects } = useRepositories();
  return useQuery({ queryKey: qk.project(key), queryFn: () => projects.get(key) });
}

/** After any project change: every project list, the project itself and its board. */
function useRefreshProject() {
  const queryClient = useQueryClient();
  return (project: Project) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
      queryClient.invalidateQueries({ queryKey: qk.project(project.key) }),
      queryClient.invalidateQueries({ queryKey: ["board", project.id] }),
    ]);
}

export function useCreateProject() {
  const { projects } = useRepositories();
  const refresh = useRefreshProject();
  return useMutation({
    mutationFn: (input: CreateProjectInput) => projects.create(input),
    // Open the new project at once; lists refresh in the background.
    onSuccess: (project) => {
      void refresh(project);
    },
  });
}

export function useCreateProjectFromTemplate() {
  const repositories = useRepositories();
  const refresh = useRefreshProject();
  return useMutation({
    mutationFn: ({ template, input }: { template: ProjectTemplate; input: CreateProjectInput }) =>
      createProjectFromTemplate(repositories, template, input, t),
    // Open the new project at once; lists refresh in the background.
    onSuccess: (project) => {
      void refresh(project);
    },
  });
}

export function useUpdateProject() {
  const { projects } = useRepositories();
  const refresh = useRefreshProject();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateProjectInput }) =>
      projects.update(id, input),
    onSuccess: refresh,
  });
}

export function useSetProjectArchived() {
  const { projects } = useRepositories();
  const refresh = useRefreshProject();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      projects.setArchived(id, archived),
    onSuccess: refresh,
  });
}

/**
 * After a status change (M2.5 step 2): the project's statuses, and everything that shows tasks,
 * as columns, groups, completion and history follow.
 */
function useRefreshStatuses(projectKey: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.project(projectKey) }),
      ...TASK_QUERY_ROOTS.map((root) => queryClient.invalidateQueries({ queryKey: [root] })),
    ]);
}

export function useCreateStatus(project: { id: string; key: string }) {
  const { statuses } = useRepositories();
  const refresh = useRefreshStatuses(project.key);
  return useMutation({
    mutationFn: (input: CreateStatusInput) => statuses.create(project.id, input),
    onSettled: refresh,
  });
}

export function useUpdateStatus(projectKey: string) {
  const { statuses } = useRepositories();
  const refresh = useRefreshStatuses(projectKey);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateStatusInput }) =>
      statuses.update(id, input),
    onSettled: refresh,
  });
}

export function useReorderStatus(projectKey: string) {
  const { statuses } = useRepositories();
  const refresh = useRefreshStatuses(projectKey);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ReorderStatusInput }) =>
      statuses.reorder(id, input),
    onSettled: refresh,
  });
}

export function useDeleteStatus(projectKey: string) {
  const { statuses } = useRepositories();
  const refresh = useRefreshStatuses(projectKey);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: DeleteStatusInput }) =>
      statuses.remove(id, input),
    onSettled: refresh,
  });
}
