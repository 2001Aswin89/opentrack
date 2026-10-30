import type { LabelRepository, ProjectRepository, StatusRepository } from "@/client/repositories";

import { createLabel, deleteLabel, listLabels, updateLabel } from "../services/label.service";
import type { ServiceContext } from "../services/context";
import {
  createProject,
  getProject,
  listProjects,
  setProjectArchived,
  updateProject,
} from "../services/project.service";
import {
  createStatus,
  deleteStatus,
  reorderStatus,
  updateStatus,
} from "../services/status.service";

/**
 * The services seen through the repository interfaces the browser store implements, so the same
 * conformance tests run against both (LLD-backend 14, step 6). The HTTP routes will call the
 * services directly; this adapter exists for tests.
 */
export function serviceRepositories(ctx: ServiceContext): {
  projects: Pick<ProjectRepository, "list" | "get" | "create" | "update" | "setArchived">;
  statuses: StatusRepository;
  labels: LabelRepository;
} {
  return {
    projects: {
      list: async (options) => ({ data: await listProjects(ctx, options), nextCursor: null }),
      get: (idOrKey) => getProject(ctx, idOrKey),
      create: (input) => createProject(ctx, input),
      update: (id, input) => updateProject(ctx, id, input),
      setArchived: (id, archived) => setProjectArchived(ctx, id, archived),
    },
    statuses: {
      create: (projectId, input) => createStatus(ctx, projectId, input),
      reorder: (id, input) => reorderStatus(ctx, id, input),
      update: (id, input) => updateStatus(ctx, id, input),
      remove: (id, input) => deleteStatus(ctx, id, input),
    },
    labels: {
      list: (options) => listLabels(ctx, options),
      create: (input) => createLabel(ctx, input),
      update: (id, input) => updateLabel(ctx, id, input),
      remove: (id) => deleteLabel(ctx, id),
    },
  };
}
