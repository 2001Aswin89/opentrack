"use client";

import { errorMessageKey } from "@/client/errors";
import { useRepositories } from "@/client/provider";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { useMoveTask } from "./queries";

/**
 * Marks a task done from outside its project (TEST-PLAN S51-01): it moves to the project's first
 * status in the done category, and the notice offers Undo, which moves it back to the status it
 * had. Resolves false when nothing was saved (the notice then says why).
 */
export function useCompleteTask() {
  const { projects } = useRepositories();
  const move = useMoveTask();
  const { toast } = useToast();
  const fail = (error: unknown) => toast({ title: t(errorMessageKey(error)), tone: "danger" });

  return async (task: Pick<Task, "id" | "key" | "projectId" | "statusId">): Promise<boolean> => {
    try {
      const project = await projects.get(task.projectId);
      const done = project.statuses.find((status) => status.category === "done");
      if (!done) {
        toast({ title: t("upcoming.noDoneStatus", { key: task.key }), tone: "danger" });
        return false;
      }
      await move.mutateAsync({ id: task.id, input: { statusId: done.id } });
    } catch (error) {
      fail(error);
      return false;
    }
    toast({
      title: t("upcoming.completed", { key: task.key }),
      action: {
        label: t("common.undo"),
        // Awaited, like the delete's Undo: the row that was ticked has gone by now.
        onClick: async () => {
          try {
            await move.mutateAsync({ id: task.id, input: { statusId: task.statusId } });
            toast({ title: t("upcoming.reopened", { key: task.key }) });
          } catch (error) {
            fail(error);
          }
        },
      },
    });
    return true;
  };
}
