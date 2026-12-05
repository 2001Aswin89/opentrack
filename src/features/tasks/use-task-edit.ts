"use client";

import { notifyManager } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { errorMessageKey } from "@/client/errors";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { useUpdateTask } from "./queries";

/** Fields that save on their own and never conflict (last write wins; HLD section 6, R2). */
export type QuickFields = Partial<
  Pick<Task, "statusId" | "priority" | "assigneeId" | "dueDate" | "repeat"> & {
    labelIds: string[];
  }
>;

/**
 * Inline edits that show at once (LLD-frontend 4.3): the new value is displayed while it saves,
 * and if saving fails it is rolled back and a notification says why. Each save is followed on
 * its own, so a field keeps its newest edit however the saves before it finish.
 */
export function useTaskEdit(task: Task) {
  const update = useUpdateTask();
  const { toast } = useToast();
  const [pending, setPending] = useState<QuickFields>({});
  const editCount = useRef(0);
  const newestEdit = useRef<Partial<Record<keyof QuickFields, number>>>({});

  function change(fields: QuickFields) {
    editCount.current += 1;
    const edit = editCount.current;
    const changed = Object.keys(fields) as (keyof QuickFields)[];
    for (const field of changed) newestEdit.current[field] = edit;
    setPending((current) => ({ ...current, ...fields }));
    // mutateAsync, because mutate's own callbacks run only for the latest call.
    update
      .mutateAsync({ id: task.id, input: fields })
      .catch((error: unknown) => toast({ title: t(errorMessageKey(error)), tone: "danger" }))
      .finally(() =>
        // The refreshed task reaches React on notifyManager's schedule. Queuing behind it keeps
        // this edit on screen until then, instead of showing the old value for a moment.
        notifyManager.schedule(() =>
          setPending((current) => {
            const next = { ...current };
            for (const field of changed) {
              if (newestEdit.current[field] === edit) delete next[field];
            }
            return next;
          }),
        ),
      );
  }

  return {
    statusId: pending.statusId ?? task.statusId,
    priority: pending.priority ?? task.priority,
    assigneeId: pending.assigneeId !== undefined ? pending.assigneeId : task.assigneeId,
    dueDate: pending.dueDate !== undefined ? pending.dueDate : task.dueDate,
    repeat: pending.repeat !== undefined ? pending.repeat : task.repeat,
    labelIds: pending.labelIds ?? task.labels.map((label) => label.id),
    change,
  };
}
