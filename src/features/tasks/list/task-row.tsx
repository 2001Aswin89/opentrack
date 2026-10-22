"use client";

import { ListChecksIcon } from "@phosphor-icons/react";

import type { ProjectWithStatuses } from "@/client/repositories";
import { CategoryChip } from "@/components/ui/category-chip";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { NavLink } from "@/lib/nav/context";
import { listStateToSearch, type ListState } from "@/lib/nav/list-state";
import { t, tp } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { DueDate } from "../due-date";
import { AssigneeField, DueDateField, PriorityField, StatusField } from "../fields";
import { useTaskEdit } from "../use-task-edit";

import type { ListColumn } from "./list-columns";

const MAX_ROW_LABELS = 3;

const NO_HIDDEN_COLUMNS: ReadonlySet<ListColumn> = new Set();

/**
 * One task in the list (DESIGN.md 9 "List row"; LLD-frontend 4.3). The title is a real link to the
 * task, so it opens in a new tab with Ctrl/Cmd+click; the other cells edit in place.
 */
export function TaskRow({
  task,
  project,
  state,
  today,
  now,
  readOnly,
  hidden = NO_HIDDEN_COLUMNS,
}: {
  task: Task;
  project: ProjectWithStatuses;
  state: ListState;
  today: string;
  now: Date;
  readOnly: boolean;
  /** Columns turned off in "Columns" (S11-05); the title always shows. */
  hidden?: ReadonlySet<ListColumn>;
}) {
  const edit = useTaskEdit(task);
  const status = project.statuses.find((s) => s.id === edit.statusId);
  const done = status?.category === "done";
  const selected = state.task === task.key;
  const shownLabels = task.labels.slice(0, MAX_ROW_LABELS);
  const hiddenLabels = task.labels.length - shownLabels.length;
  const of = (field: string) => t("task.fieldOf", { field, key: task.key });
  const show = (column: ListColumn) => !hidden.has(column);

  return (
    <tr
      className={cn(
        "border-t border-border [contain-intrinsic-size:auto_var(--size-row)] [content-visibility:auto] hover:bg-surface-muted",
        selected && "bg-accent-subtle hover:bg-accent-subtle",
      )}
    >
      {show("key") ? (
        <td className="hidden w-20 px-3 py-1.5 align-middle font-mono text-xs text-fg-muted @2xl:table-cell">
          <span translate="no">{task.key}</span>
        </td>
      ) : null}
      <td className="min-w-0 px-3 py-1.5 align-middle">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-xs text-fg-muted @2xl:hidden" translate="no">
            {task.key}
          </span>
          <NavLink
            to={{ name: "project", key: project.key, view: "list" }}
            search={listStateToSearch({ ...state, task: task.key })}
            data-task-link={task.key}
            aria-current={selected ? "true" : undefined}
            className="min-w-0 max-w-full truncate text-sm text-fg hover:underline"
          >
            {task.title}
          </NavLink>
          {shownLabels.map((label) => (
            <CategoryChip key={label.id} color={label.color}>
              {label.name}
            </CategoryChip>
          ))}
          {hiddenLabels > 0 ? (
            <span className="text-xs text-fg-muted">
              <span aria-hidden>{t("task.moreLabels", { count: hiddenLabels })}</span>
              <span className="sr-only">{tp("task.moreLabelsName", hiddenLabels)}</span>
            </span>
          ) : null}
          {task.subtaskCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs text-fg-secondary tabular-nums">
              <ListChecksIcon aria-hidden className="size-3.5" />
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
      </td>
      {show("status") ? (
        <td className="hidden w-32 px-1.5 py-1.5 align-middle @2xl:table-cell">
          <StatusField
            label={of(t("task.status"))}
            statuses={project.statuses}
            value={edit.statusId}
            disabled={readOnly}
            onChange={(statusId) => edit.change({ statusId })}
          />
        </td>
      ) : null}
      {show("priority") ? (
        <td className="w-12 px-1.5 py-1.5 align-middle @2xl:w-32">
          <span className="@2xl:hidden">
            <PriorityField
              iconOnly
              label={of(t("task.priorityLabel"))}
              value={edit.priority}
              disabled={readOnly}
              onChange={(priority) => edit.change({ priority })}
            />
          </span>
          <span className="hidden @2xl:inline">
            <PriorityField
              label={of(t("task.priorityLabel"))}
              value={edit.priority}
              disabled={readOnly}
              onChange={(priority) => edit.change({ priority })}
            />
          </span>
        </td>
      ) : null}
      {show("assignee") ? (
        <td className="hidden w-32 px-1.5 py-1.5 align-middle @4xl:table-cell">
          <AssigneeField
            label={of(t("task.assignee"))}
            value={edit.assigneeId}
            disabled={readOnly}
            onChange={(assigneeId) => edit.change({ assigneeId })}
          />
        </td>
      ) : null}
      {show("due") ? (
        <td className="w-20 px-1.5 py-1.5 align-middle @2xl:w-44">
          {/* Narrow lists show the date as text; it is edited in the drawer there. */}
          <span className="@2xl:hidden">
            {edit.dueDate ? <DueDate date={edit.dueDate} today={today} done={done} /> : null}
          </span>
          <span className="hidden @2xl:inline">
            <DueDateField
              label={of(t("task.dueDate"))}
              value={edit.dueDate}
              overdue={!done && edit.dueDate !== null && edit.dueDate < today}
              disabled={readOnly}
              onChange={(dueDate) => edit.change({ dueDate })}
            />
          </span>
        </td>
      ) : null}
      {show("updated") ? (
        <td className="hidden w-24 px-3 py-1.5 align-middle text-xs text-fg-muted @4xl:table-cell">
          <Tooltip content={formatDateTime(task.updatedAt)}>
            <time dateTime={task.updatedAt} tabIndex={-1}>
              {formatRelativeTime(task.updatedAt, now)}
            </time>
          </Tooltip>
        </td>
      ) : null}
    </tr>
  );
}
