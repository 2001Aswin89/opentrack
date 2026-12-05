import { listMembers } from "../services/member.service";
import type { Repositories } from "@/client/repositories";

import {
  createComment,
  deleteComment,
  listComments,
  updateComment,
} from "../services/comment.service";
import { createLabel, deleteLabel, listLabels, updateLabel } from "../services/label.service";
import type { ServiceContext } from "../services/context";
import {
  board,
  createProject,
  getProject,
  listProjects,
  setProjectArchived,
  updateProject,
} from "../services/project.service";
import {
  countTasks,
  upcomingTasks,
  createTask,
  getTask,
  getTaskByKey,
  listTasks,
  moveTask,
  removeTask,
  restoreTask,
  setTaskLabelIds,
  taskActivity,
  updateTask,
} from "../services/task.service";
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
export function serviceRepositories(ctx: ServiceContext): Repositories {
  return {
    projects: {
      list: async (options) => ({ data: await listProjects(ctx, options), nextCursor: null }),
      get: (idOrKey) => getProject(ctx, idOrKey),
      create: (input) => createProject(ctx, input),
      update: (id, input) => updateProject(ctx, id, input),
      setArchived: (id, archived) => setProjectArchived(ctx, id, archived),
      board: (projectIdOrKey, filter, perColumn) => board(ctx, projectIdOrKey, filter, perColumn),
    },
    tasks: {
      list: (filter, options) => listTasks(ctx, filter, options),
      counts: (filter, by) => countTasks(ctx, filter, by),
      upcoming: (query) => upcomingTasks(ctx, query),
      get: (id) => getTask(ctx, id),
      getByKey: (key) => getTaskByKey(ctx, key),
      create: (input) => createTask(ctx, input),
      update: (id, input) => updateTask(ctx, id, input),
      move: (id, input) => moveTask(ctx, id, input),
      remove: (id) => removeTask(ctx, id),
      restore: (id) => restoreTask(ctx, id),
      setLabels: (id, labelIds) => setTaskLabelIds(ctx, id, labelIds),
      activity: (id) => taskActivity(ctx, id),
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
    comments: {
      list: (taskId, options) => listComments(ctx, taskId, options),
      create: (taskId, input) => createComment(ctx, taskId, input),
      update: (id, input) => updateComment(ctx, id, input),
      remove: (id) => deleteComment(ctx, id),
    },
    members: {
      list: () => listMembers(ctx),
    },
  };
}
