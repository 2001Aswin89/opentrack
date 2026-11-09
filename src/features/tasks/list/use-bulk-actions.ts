"use client";

import { errorMessageKey } from "@/client/errors";
import { useToast } from "@/components/ui/toast";
import { t, tp } from "@/lib/i18n";
import type { Status } from "@/shared/schemas/status";
import type { Priority, Task, UpdateTaskInput } from "@/shared/schemas/task";

import { priorityName } from "../priority";
import { useRemoveTask, useRestoreTask, useUpdateTask } from "../queries";

import { runEach } from "./run-each";

type Selected = Pick<Task, "id" | "statusId" | "priority" | "dueDate">;

/**
 * Status, priority, due date and delete for several tasks at once (TEST-PLAN S56-02 to S56-04,
 * S57-01), built on the
 * single-task calls so both stores behave the same. Each notice offers Undo, which puts every task
 * back as it was; a notice says how many could not be saved.
 */
export function useBulkActions() {
  const update = useUpdateTask();
  const remove = useRemoveTask();
  const restore = useRestoreTask();
  const { toast } = useToast();

  const reportFailures = (failed: number, error: unknown) => {
    if (failed === 0) return;
    toast({
      title: `${tp("bulk.failed", failed)} ${t(errorMessageKey(error))}`,
      tone: "danger",
    });
  };

  /** Shows what was done, with an Undo that reverts each task that changed. */
  const announce = <T>(title: string, done: T[], revert: (item: T) => Promise<unknown>) => {
    if (done.length === 0) return;
    toast({
      title,
      action: {
        label: t("common.undo"),
        // Awaited, like the single-task Undo: the bar that started this has gone by now.
        onClick: async () => {
          const undone = await runEach(done, revert);
          if (undone.done.length > 0) toast({ title: tp("bulk.undone", undone.done.length) });
          reportFailures(undone.failed, undone.error);
        },
      },
    });
  };

  const change = async (
    tasks: readonly Selected[],
    input: UpdateTaskInput,
    title: (count: number) => string,
    before: (task: Selected) => UpdateTaskInput,
  ) => {
    const result = await runEach(tasks, (task) => update.mutateAsync({ id: task.id, input }));
    announce(title(result.done.length), result.done, (task) =>
      update.mutateAsync({ id: task.id, input: before(task) }),
    );
    reportFailures(result.failed, result.error);
  };

  return {
    setStatus: (tasks: readonly Selected[], status: Status) =>
      change(
        tasks,
        { statusId: status.id },
        (count) => tp("bulk.moved", count, { status: status.name }),
        (task) => ({ statusId: task.statusId }),
      ),
    setPriority: (tasks: readonly Selected[], priority: Priority) =>
      change(
        tasks,
        { priority },
        (count) => tp("bulk.prioritised", count, { priority: t(priorityName(priority)) }),
        (task) => ({ priority: task.priority as Priority }),
      ),
    /** A new due date, or none (S57-01); `name` says it in the notice ("Tomorrow"). */
    setDueDate: (tasks: readonly Selected[], dueDate: string | null, name: string) =>
      change(
        tasks,
        { dueDate },
        (count) =>
          dueDate === null ? tp("bulk.dueCleared", count) : tp("bulk.dueSet", count, { due: name }),
        (task) => ({ dueDate: task.dueDate }),
      ),
    remove: async (tasks: readonly Selected[]) => {
      const result = await runEach(tasks, (task) => remove.mutateAsync(task.id));
      announce(tp("bulk.deleted", result.done.length), result.done, (task) =>
        restore.mutateAsync(task.id),
      );
      reportFailures(result.failed, result.error);
    },
  };
}
