"use client";

import { errorMessageKey } from "@/client/errors";
import { useRepositories } from "@/client/provider";
import type { ProjectWithStatuses } from "@/client/repositories";
import { useToast } from "@/components/ui/toast";
import { useNavigation, useRoute } from "@/lib/nav/context";
import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { useCreateTask } from "./queries";

/** A task copy's subtasks are read in one page; more than this is unusual for one task. */
const SUBTASK_PAGE = 200;

/**
 * Duplicates a task (TEST-PLAN S52-01, S54-01), the quick way to repeat work such as a monthly
 * invoice: title, description, priority, labels, due date, repeat and subtasks are copied, comments
 * and history are not. A copy of a done task starts open, in the project's first status, and its
 * subtasks always start open, so the copy is fresh work. The notice's Open shows the copy where
 * you are.
 */
export function useDuplicateTask() {
  const { tasks } = useRepositories();
  const create = useCreateTask();
  const navigation = useNavigation();
  const route = useRoute();
  const { toast } = useToast();

  return async (task: Task, project: ProjectWithStatuses): Promise<Task | null> => {
    const category = project.statuses.find((status) => status.id === task.statusId)?.category;
    try {
      const copy = await create.mutateAsync({
        projectId: task.projectId,
        title: task.title,
        description: task.description,
        statusId: category === "done" ? undefined : task.statusId,
        priority: task.priority,
        assigneeId: task.assigneeId,
        parentId: task.parentId,
        dueDate: task.dueDate,
        repeat: task.repeat,
        labelIds: task.labels.map((label) => label.id),
      });
      if (task.subtaskCount > 0) {
        const { data: subtasks } = await tasks.list(
          { projectId: task.projectId, parentId: task.id, sort: "board" },
          { limit: SUBTASK_PAGE },
        );
        for (const subtask of subtasks) {
          await create.mutateAsync({
            projectId: task.projectId,
            title: subtask.title,
            description: subtask.description,
            priority: subtask.priority,
            assigneeId: subtask.assigneeId,
            parentId: copy.id,
            dueDate: subtask.dueDate,
            labelIds: subtask.labels.map((label) => label.id),
          });
        }
      }
      toast({
        title: t("task.duplicated", { key: task.key, copy: copy.key }),
        action: {
          label: t("board.open"),
          onClick: () => {
            const to =
              route.name === "project" ? route : { name: "project" as const, key: project.key };
            navigation.navigate(to, { search: { task: copy.key } });
          },
        },
      });
      return copy;
    } catch (error) {
      toast({ title: t(errorMessageKey(error)), tone: "danger" });
      return null;
    }
  };
}
