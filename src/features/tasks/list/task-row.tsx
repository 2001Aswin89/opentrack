"use client";

import { ListChecksIcon } from "@phosphor-icons/react";
import { memo, type ComponentProps } from "react";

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
import { RepeatMark } from "../repeat-mark";

const MAX_ROW_LABELS = 3;

const NO_HIDDEN_COLUMNS: ReadonlySet<ListColumn> = new Set();

/**
 * One task in the list (DESIGN.md 9 "List row"; LLD-frontend 4.3). The title is a real link to the
 * task, so it opens in a new tab with Ctrl/Cmd+click; the other cells edit in place.
 */
function TaskRowView({
  task,
  project,
  state,
  today,
  now,
  readOnly,
  hidden = NO_HIDDEN_COLUMNS,
  checked = false,
  onSelect,
}: {
  task: Task;
  project: ProjectWithStatuses;
  state: ListState;
  today: string;
  now: Date;
  readOnly: boolean;
  /** Columns turned off in "Columns" (S11-05); the title always shows. */
  hidden?: ReadonlySet<ListColumn>;
  /** Selection for bulk actions (S56-01); no checkbox without it (an archived project). */
  checked?: boolean;
  onSelect?: (task: Task, checked: boolean) => void;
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
    <div
      role="row"
      className={cn(
        "flex border-t border-border [contain-intrinsic-size:auto_var(--size-row)] [content-visibility:auto] transition-feedback hover:bg-surface-muted",
        selected && "bg-accent-subtle hover:bg-accent-subtle",
      )}
    >
      {onSelect ? (
        <div role="cell" className="flex w-9 shrink-0 items-center justify-center ps-1.5">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => onSelect(task, event.target.checked)}
            aria-label={t("bulk.select", { key: task.key, title: task.title })}
          />
        </div>
      ) : null}
      {show("key") ? (
        <div
          role="cell"
          className="hidden w-20 shrink-0 items-center px-3 py-1.5 font-mono text-xs text-fg-muted @2xl:flex"
        >
          <span translate="no">{task.key}</span>
        </div>
      ) : null}
      <div role="cell" className="flex min-w-0 flex-1 items-center px-3 py-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {/* Key and title stay on one line and the title truncates (DESIGN.md 9); labels wrap. */}
          <span className="flex min-w-0 max-w-full items-baseline gap-2">
            <span
              className="shrink-0 font-mono text-xs whitespace-nowrap text-fg-muted @2xl:hidden"
              translate="no"
            >
              {task.key}
            </span>
            <NavLink
              to={{ name: "project", key: project.key, view: "list" }}
              search={listStateToSearch({ ...state, task: task.key })}
              data-task-link={task.key}
              aria-current={selected ? "true" : undefined}
              className="min-w-0 truncate text-sm text-fg hover:underline"
            >
              {task.title}
            </NavLink>
          </span>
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
          <RepeatMark repeat={task.repeat} />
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
      </div>
      {show("status") ? (
        <div role="cell" className="hidden w-36 shrink-0 items-center px-1.5 py-1.5 @2xl:flex">
          <StatusField
            lazy
            label={of(t("task.status"))}
            statuses={project.statuses}
            value={edit.statusId}
            disabled={readOnly}
            onChange={(statusId) => edit.change({ statusId })}
          />
        </div>
      ) : null}
      {show("priority") ? (
        <div role="cell" className="flex w-12 shrink-0 items-center px-1.5 py-1.5 @2xl:w-32">
          <PriorityField
            lazy
            compact
            label={of(t("task.priorityLabel"))}
            value={edit.priority}
            disabled={readOnly}
            onChange={(priority) => edit.change({ priority })}
          />
        </div>
      ) : null}
      {show("assignee") ? (
        <div role="cell" className="hidden w-36 shrink-0 items-center px-1.5 py-1.5 @4xl:flex">
          <AssigneeField
            lazy
            label={of(t("task.assignee"))}
            value={edit.assigneeId}
            disabled={readOnly}
            onChange={(assigneeId) => edit.change({ assigneeId })}
          />
        </div>
      ) : null}
      {show("due") ? (
        <div role="cell" className="flex w-20 shrink-0 items-center px-1.5 py-1.5 @2xl:w-40">
          {/* Narrow lists show the date as text; it is edited in the drawer there. */}
          <span className="@2xl:hidden">
            {edit.dueDate ? <DueDate date={edit.dueDate} today={today} done={done} /> : null}
          </span>
          <span className="hidden @2xl:inline">
            <DueDateField
              lazy={{ today, done }}
              label={of(t("task.dueDate"))}
              value={edit.dueDate}
              overdue={!done && edit.dueDate !== null && edit.dueDate < today}
              disabled={readOnly}
              onChange={(dueDate) => edit.change({ dueDate })}
            />
          </span>
        </div>
      ) : null}
      {show("updated") ? (
        <div
          role="cell"
          className="hidden w-28 shrink-0 items-center px-3 py-1.5 text-xs whitespace-nowrap text-fg-muted @5xl:flex"
        >
          <Tooltip content={formatDateTime(task.updatedAt)}>
            <time dateTime={task.updatedAt} tabIndex={-1}>
              {formatRelativeTime(task.updatedAt, now)}
            </time>
          </Tooltip>
        </div>
      ) : null}
    </div>
  );
}

type RowProps = ComponentProps<typeof TaskRowView>;

/** The list state as it shapes a row's link, without the open task (which changes per click). */
const linkState = (state: ListState) =>
  JSON.stringify(listStateToSearch({ ...state, task: undefined }));

/**
 * A row re-renders only when its own task, its look or the list's filters change. Opening another
 * task changes the list state but not this row, unless it was or becomes the open one
 * (docs/PERFORMANCE.md).
 */
export const TaskRow = memo(
  TaskRowView,
  (before: RowProps, after: RowProps) =>
    before.task === after.task &&
    before.project === after.project &&
    before.today === after.today &&
    before.now === after.now &&
    before.readOnly === after.readOnly &&
    before.hidden === after.hidden &&
    before.checked === after.checked &&
    before.onSelect === after.onSelect &&
    (before.state.task === before.task.key) === (after.state.task === after.task.key) &&
    linkState(before.state) === linkState(after.state),
);
