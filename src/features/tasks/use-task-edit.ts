"use client";

import { useState } from "react";

import { errorMessageKey } from "@/client/errors";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { useUpdateTask } from "./queries";

/** Fields that save on their own and never conflict (last write wins; HLD section 6, R2). */
export type QuickFields = Partial<
  Pick<Task, "statusId" | "priority" | "assigneeId" | "dueDate"> & { labelIds: string[] }
>;

/**
 * Inline edits that show at once (LLD-frontend 4.3): the new value is displayed while it saves,
 * and if saving fails it is rolled back and a notification says why.
 */
export function useTaskEdit(task: Task) {
  const update = useUpdateTask();
  const { toast } = useToast();
  const [pending, setPending] = useState<QuickFields>({});

  function change(fields: QuickFields) {
    setPending((current) => ({ ...current, ...fields }));
    update.mutate(
      { id: task.id, input: fields },
      {
        onError: (error) => toast({ title: t(errorMessageKey(error)), tone: "danger" }),
        onSettled: () =>
          setPending((current) => {
            const next = { ...current };
            for (const field of Object.keys(fields) as (keyof QuickFields)[]) delete next[field];
            return next;
          }),
      },
    );
  }

  return {
    statusId: pending.statusId ?? task.statusId,
    priority: pending.priority ?? task.priority,
    assigneeId: pending.assigneeId !== undefined ? pending.assigneeId : task.assigneeId,
    dueDate: pending.dueDate !== undefined ? pending.dueDate : task.dueDate,
    labelIds: pending.labelIds ?? task.labels.map((label) => label.id),
    change,
  };
}
