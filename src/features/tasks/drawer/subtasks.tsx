"use client";

import { useId, useState, type FormEvent } from "react";

import { errorMessageKey } from "@/client/errors";
import type { ProjectWithStatuses } from "@/client/repositories";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { NavLink } from "@/lib/nav/context";
import { listStateToSearch, type ListState } from "@/lib/nav/list-state";
import type { ProjectView } from "@/lib/nav/routes";
import { t, tp } from "@/lib/i18n";
import { TASK_TITLE_MAX_LENGTH, type Task } from "@/shared/schemas/task";

import { useCreateTask, useMoveTask, useSubtasks } from "../queries";

/**
 * Subtasks (LLD-frontend 4.5): add inline (Enter keeps the field ready for the next one), check
 * off (moves to the project's first done status; unchecking moves to its first to-do status).
 */
export function Subtasks({
  project,
  task,
  view,
  state,
  readOnly,
}: {
  project: ProjectWithStatuses;
  task: Task;
  view: ProjectView | undefined;
  state: ListState;
  readOnly: boolean;
}) {
  const subtasks = useSubtasks(project.id, task.id);
  const move = useMoveTask();
  const create = useCreateTask();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const inputId = useId();
  const headingId = useId();
  const doneStatus = project.statuses.find((s) => s.category === "done");
  const todoStatus = project.statuses.find((s) => s.category === "todo");
  // Checking off shows at once, before the save finishes (like every inline edit).
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const isDone = (subtask: Task) =>
    pending[subtask.id] ??
    project.statuses.find((s) => s.id === subtask.statusId)?.category === "done";
  const fail = (error: unknown) => toast({ title: t(errorMessageKey(error)), tone: "danger" });

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = title.trim();
    if (!text || create.isPending) return;
    try {
      await create.mutateAsync({ projectId: project.id, parentId: task.id, title: text });
      setTitle("");
    } catch (error) {
      fail(error);
    }
  }

  const list = subtasks.data ?? [];
  const doneCount = list.filter(isDone).length;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={headingId} className="text-sm font-medium text-fg">
          {t("subtasks.heading")}
        </h3>
        {list.length > 0 ? (
          <span className="text-xs text-fg-muted tabular-nums">
            {tp("task.subtasks", list.length, { done: doneCount, total: list.length })}
          </span>
        ) : null}
      </div>
      {subtasks.isPending ? (
        <div aria-hidden className="flex flex-col gap-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      ) : (
        <ul className="flex flex-col">
          {list.map((subtask) => {
            const done = isDone(subtask);
            const target = done ? todoStatus : doneStatus;
            return (
              <li key={subtask.id} className="flex min-h-(--size-row) items-center gap-2">
                <input
                  type="checkbox"
                  checked={done}
                  disabled={readOnly || !target}
                  aria-label={t(done ? "subtasks.markNotDone" : "subtasks.markDone", {
                    title: subtask.title,
                  })}
                  onChange={() => {
                    if (!target) return;
                    setPending((current) => ({ ...current, [subtask.id]: !done }));
                    move.mutate(
                      { id: subtask.id, input: { statusId: target.id } },
                      {
                        onError: fail,
                        onSettled: () =>
                          setPending((current) => {
                            const next = { ...current };
                            delete next[subtask.id];
                            return next;
                          }),
                      },
                    );
                  }}
                  className="size-4 shrink-0 accent-(--accent)"
                />
                <NavLink
                  to={{ name: "project", key: project.key, view }}
                  search={listStateToSearch({ ...state, task: subtask.key })}
                  className={
                    done
                      ? "min-w-0 truncate text-sm text-fg-muted line-through"
                      : "min-w-0 truncate text-sm text-fg hover:underline"
                  }
                >
                  {subtask.title}
                </NavLink>
              </li>
            );
          })}
        </ul>
      )}
      {readOnly ? null : (
        <form onSubmit={add}>
          <label htmlFor={inputId} className="sr-only">
            {t("subtasks.add")}
          </label>
          <input
            id={inputId}
            value={title}
            maxLength={TASK_TITLE_MAX_LENGTH}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("subtasks.addPlaceholder")}
            autoComplete="off"
            className="h-(--size-control) w-full rounded-control border border-border-strong bg-surface px-2.5 text-sm text-fg placeholder:text-fg-muted"
          />
        </form>
      )}
    </section>
  );
}
