import type { Repositories } from "../repositories";

import type { LocalCommands } from "./commands";

/**
 * The repository interfaces over the synchronous commands. Every method is async, so a thrown
 * AppError reaches the UI as a rejected promise, exactly like a failed HTTP call.
 */
export function createRepositoriesFromCommands(
  commands: LocalCommands,
  /** The browser's one person, its only member (S61-07). */
  currentUserId: string,
): Repositories {
  return {
    projects: {
      list: async (options) => commands.listProjects(options),
      get: async (idOrKey) => commands.getProject(idOrKey),
      create: async (input) => commands.createProject(input),
      update: async (id, input) => commands.updateProject(id, input),
      setArchived: async (id, archived) => commands.setProjectArchived(id, archived),
      board: async (projectId, filter, perColumn) => commands.board(projectId, filter, perColumn),
    },
    statuses: {
      create: async (projectId, input) => commands.createStatus(projectId, input),
      reorder: async (id, input) => commands.reorderStatus(id, input),
      update: async (id, input) => commands.updateStatus(id, input),
      remove: async (id, input) => commands.deleteStatus(id, input),
    },
    tasks: {
      list: async (filter, options) => commands.listTasks(filter, options),
      counts: async (filter, by) => commands.countTasks(filter, by),
      upcoming: async (query) => commands.upcomingTasks(query),
      get: async (id) => commands.getTask(id),
      getByKey: async (key) => commands.getTaskByKey(key),
      create: async (input) => commands.createTask(input),
      update: async (id, input) => commands.updateTask(id, input),
      move: async (id, input) => commands.moveTask(id, input),
      remove: async (id) => commands.removeTask(id),
      restore: async (id) => commands.restoreTask(id),
      setLabels: async (id, labelIds) => commands.setTaskLabels(id, labelIds),
      activity: async (id) => commands.taskActivity(id),
    },
    labels: {
      list: async (options) => commands.listLabels(options),
      create: async (input) => commands.createLabel(input),
      update: async (id, input) => commands.updateLabel(id, input),
      remove: async (id) => commands.deleteLabel(id),
    },
    comments: {
      list: async (taskId, options) => commands.listComments(taskId, options),
      create: async (taskId, input) => commands.createComment(taskId, input),
      update: async (id, input) => commands.updateComment(id, input),
      remove: async (id) => commands.deleteComment(id),
    },
    members: {
      // Screens name the current person from the session; the store keeps no name or email.
      list: async () => [
        {
          id: currentUserId,
          name: "",
          email: null,
          role: "owner",
          joinedAt: new Date(0).toISOString(),
        },
      ],
    },
  };
}
