"use client";

import { errorMessageKey } from "@/client/errors";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { useRemoveTask, useRestoreTask } from "./queries";

/**
 * Deletes a task (after the caller's confirmation) and offers Undo in the notification, from the
 * drawer and from a board card's menu (QA round 1, S20-05). Resolves once deleted; rejects, with
 * a notification shown, if deleting failed.
 */
export function useDeleteTask() {
  const remove = useRemoveTask();
  const restore = useRestoreTask();
  const { toast } = useToast();

  return async (task: Pick<Task, "id" | "key">) => {
    try {
      await remove.mutateAsync(task.id);
    } catch (error) {
      toast({ title: t(errorMessageKey(error)), tone: "danger" });
      throw error;
    }
    toast({
      title: t("drawer.deleted", { key: task.key }),
      action: {
        label: t("common.undo"),
        // Awaited, not mutate callbacks: the drawer that deleted the task has closed by now, and
        // a closed component's mutate callbacks never run.
        onClick: async () => {
          try {
            await restore.mutateAsync(task.id);
            toast({ title: t("drawer.restored", { key: task.key }) });
          } catch (error) {
            toast({ title: t(errorMessageKey(error)), tone: "danger" });
          }
        },
      },
    });
  };
}
