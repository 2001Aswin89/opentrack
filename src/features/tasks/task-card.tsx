import { ListChecksIcon } from "@phosphor-icons/react";

import { CategoryChip } from "@/components/ui/category-chip";
import { t, tp } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { DueDate } from "./due-date";
import { PriorityIcon, priorityName } from "./priority";
import { RepeatMark } from "./repeat-mark";

const MAX_CARD_LABELS = 3;

/** Key, labels, due date, priority and subtask progress, shared by board cards and list rows. */
export function TaskMeta({ task, today, done }: { task: Task; today: string; done: boolean }) {
  const shown = task.labels.slice(0, MAX_CARD_LABELS);
  const hidden = task.labels.length - shown.length;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-mono text-xs whitespace-nowrap text-fg-muted" translate="no">
        {task.key}
      </span>
      {shown.map((label) => (
        <CategoryChip key={label.id} color={label.color}>
          {label.name}
        </CategoryChip>
      ))}
      {hidden > 0 ? (
        <span className="text-xs text-fg-muted">
          <span aria-hidden>{t("task.moreLabels", { count: hidden })}</span>
          <span className="sr-only">{tp("task.moreLabelsName", hidden)}</span>
        </span>
      ) : null}
      {task.dueDate ? <DueDate date={task.dueDate} today={today} done={done} /> : null}
      {task.priority > 0 ? (
        <span className="inline-flex items-center">
          <PriorityIcon priority={task.priority} />
          <span className="sr-only">
            {t("task.priority", { priority: t(priorityName(task.priority)) })}
          </span>
        </span>
      ) : null}
      <RepeatMark repeat={task.repeat} />
      {task.subtaskCount > 0 ? (
        <span className="inline-flex items-center gap-1 text-xs text-fg-secondary tabular-nums">
          <ListChecksIcon aria-hidden className="size-3.5 shrink-0" />
          <span aria-hidden>
            {task.subtaskDoneCount}/{task.subtaskCount}
          </span>
          <span className="sr-only">
            {tp("task.subtasks", task.subtaskCount, {
              done: task.subtaskDoneCount,
              total: task.subtaskCount,
            })}
          </span>
        </span>
      ) : null}
    </div>
  );
}

/** A card's content (DESIGN.md 9), shared by the board card and the lifted card while dragging. */
export function TaskCard({ task, today, done }: { task: Task; today: string; done: boolean }) {
  return (
    <div className="flex flex-col gap-2 rounded-card border border-border bg-surface-raised p-3 shadow-1 transition-feedback hover:border-border-strong">
      {/* pe-8 leaves room for the card's Move menu button. */}
      <p className="line-clamp-2 pe-8 text-sm text-fg">{task.title}</p>
      <TaskMeta task={task} today={today} done={done} />
    </div>
  );
}
