"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretDownIcon,
  CaretRightIcon,
  ListBulletsIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { errorMessageKey } from "@/client/errors";
import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingRegion } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { DEFAULT_SORT, type ListState, type SortDirection } from "@/lib/nav/list-state";
import { t, type MessageKey } from "@/lib/i18n";
import { useToday } from "@/lib/use-today";
import type { Status } from "@/shared/schemas/status";
import type { TaskSort } from "@/shared/schemas/task";

import { useBoard, useStatusTasks } from "../queries";
import { StatusIcon } from "../status-icon";
import { ListSkeleton } from "../task-skeletons";

import { TaskRow } from "./task-row";

/** Columns that sort, with the direction a first click uses (newest or highest first). */
const SORTABLE: Partial<Record<string, { sort: TaskSort; first: SortDirection }>> = {
  priority: { sort: "priority", first: "desc" },
  due: { sort: "due", first: "asc" },
  updated: { sort: "updated", first: "desc" },
};

const SORT_NAMES: Record<TaskSort, MessageKey> = {
  board: "list.sortBoard",
  priority: "list.sortPriority",
  due: "list.sortDue",
  updated: "list.sortUpdated",
  created: "list.sortCreated",
};

const DEFAULT_DIRECTION: Record<TaskSort, SortDirection> = {
  board: "asc",
  priority: "desc",
  due: "asc",
  updated: "desc",
  created: "desc",
};

type ListProps = {
  project: ProjectWithStatuses;
  state: ListState;
  onStateChange: (next: ListState) => void;
};

/** The list view (LLD-frontend 4.3): tasks grouped by status, sortable, edited in place. */
export function TaskList({ project, state, onStateChange }: ListProps) {
  const board = useBoard(project.id);
  const today = useToday();
  const [now] = useState(() => new Date());
  const readOnly = project.archivedAt !== null;

  if (board.isPending) {
    return (
      <LoadingRegion label={t("tasks.loading")}>
        <ListSkeleton />
      </LoadingRegion>
    );
  }
  if (board.isError) {
    return (
      <div role="alert" className="flex items-center gap-3 text-sm text-danger">
        {t(errorMessageKey(board.error))}
        <Button variant="secondary" size="compact" onClick={() => board.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  const counts = new Map(board.data.columns.map((column) => [column.statusId, column.count]));
  const total = board.data.columns.reduce((sum, column) => sum + column.count, 0);
  if (total === 0) {
    return (
      <EmptyState
        icon={<ListBulletsIcon />}
        heading={t("list.emptyHeading")}
        body={t("list.emptyBody")}
      />
    );
  }

  const direction = state.dir ?? DEFAULT_DIRECTION[state.sort];
  const sortBy = (column: string) => {
    const option = SORTABLE[column];
    if (!option) return;
    const flipped = direction === "asc" ? "desc" : "asc";
    onStateChange({
      ...state,
      sort: option.sort,
      dir: state.sort === option.sort ? flipped : option.first,
    });
  };

  return (
    <div className="@container flex flex-col gap-6">
      {state.sort !== DEFAULT_SORT ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-fg-secondary">
          <span>
            {t("list.sortedBy", {
              sort: t(SORT_NAMES[state.sort]),
              direction: t(direction === "asc" ? "list.ascending" : "list.descending"),
            })}
          </span>
          <Button
            variant="ghost"
            size="compact"
            onClick={() => onStateChange({ ...state, sort: DEFAULT_SORT, dir: undefined })}
          >
            {t("list.resetSort")}
          </Button>
        </div>
      ) : null}
      {project.statuses.map((status) => (
        <StatusGroup
          key={status.id}
          project={project}
          status={status}
          count={counts.get(status.id) ?? 0}
          state={state}
          onStateChange={onStateChange}
          direction={direction}
          sortBy={sortBy}
          today={today}
          now={now}
          readOnly={readOnly}
        />
      ))}
    </div>
  );
}

function SortHeader({
  column,
  label,
  state,
  direction,
  sortBy,
  className,
}: {
  column: string;
  label: string;
  state: ListState;
  direction: SortDirection;
  sortBy: (column: string) => void;
  className?: string;
}) {
  const active = SORTABLE[column]?.sort === state.sort;
  const Arrow = direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : undefined}
      className={cn("px-1.5 py-1.5 text-start font-medium", className)}
    >
      <button
        type="button"
        onClick={() => sortBy(column)}
        className="inline-flex h-(--size-control-compact) items-center gap-1 rounded-control px-1.5 hover:bg-surface hover:text-fg"
      >
        {label}
        {active ? <Arrow aria-hidden className="size-3" /> : null}
      </button>
    </th>
  );
}

function StatusGroup({
  project,
  status,
  count,
  state,
  onStateChange,
  direction,
  sortBy,
  today,
  now,
  readOnly,
}: ListProps & {
  status: Status;
  count: number;
  direction: SortDirection;
  sortBy: (column: string) => void;
  today: string;
  now: Date;
  readOnly: boolean;
}) {
  const collapsed = state.collapsed.includes(status.id);
  const tasks = useStatusTasks({
    projectId: project.id,
    statusId: status.id,
    sort: state.sort,
    dir: state.dir,
    enabled: !collapsed && count > 0,
  });
  const rows = tasks.data?.pages.flatMap((page) => page.data) ?? [];
  const tableId = `group-${status.id}`;
  const headingId = `group-heading-${status.id}`;

  const toggle = () =>
    onStateChange({
      ...state,
      collapsed: collapsed
        ? state.collapsed.filter((id) => id !== status.id)
        : [...state.collapsed, status.id],
    });

  const Caret = collapsed ? CaretRightIcon : CaretDownIcon;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-sm font-medium text-fg">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-controls={tableId}
          className="-ms-1.5 inline-flex h-(--size-control-compact) items-center gap-2 rounded-control px-1.5 hover:bg-surface-muted"
        >
          <Caret aria-hidden className="size-3.5 text-fg-muted" />
          <StatusIcon category={status.category} />
          <span>{status.name}</span>
          <span className="text-xs font-normal text-fg-muted">
            <span className="sr-only">, </span>
            {count}
          </span>
        </button>
      </h2>
      {collapsed ? null : count === 0 ? (
        <p id={tableId} className="text-xs text-fg-muted">
          {t("tasks.emptyStatus")}
        </p>
      ) : tasks.isPending ? (
        <LoadingRegion label={t("tasks.loading")} className="rounded-card border border-border">
          <ListSkeleton />
        </LoadingRegion>
      ) : tasks.isError ? (
        <div role="alert" className="flex items-center gap-3 text-sm text-danger">
          {t(errorMessageKey(tasks.error))}
          <Button variant="secondary" size="compact" onClick={() => tasks.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <div id={tableId} className="rounded-card border border-border bg-surface">
          <table className="w-full table-fixed border-collapse">
            <caption className="sr-only">
              {t("tasks.statusCount", { status: status.name, count })}
            </caption>
            <thead className="text-xs text-fg-muted">
              <tr className="bg-surface-muted">
                <th
                  scope="col"
                  className="hidden w-20 px-3 py-1.5 text-start font-medium @2xl:table-cell"
                >
                  {t("list.key")}
                </th>
                <th scope="col" className="px-3 py-1.5 text-start font-medium">
                  {t("list.title")}
                </th>
                <th
                  scope="col"
                  className="hidden w-32 px-3 py-1.5 text-start font-medium @2xl:table-cell"
                >
                  {t("task.status")}
                </th>
                <SortHeader
                  column="priority"
                  label={t("task.priorityLabel")}
                  className="w-12 @2xl:w-32"
                  {...{ state, direction, sortBy }}
                />
                <th
                  scope="col"
                  className="hidden w-32 px-3 py-1.5 text-start font-medium @4xl:table-cell"
                >
                  {t("task.assignee")}
                </th>
                <SortHeader
                  column="due"
                  label={t("task.dueDate")}
                  className="w-20 @2xl:w-44"
                  {...{ state, direction, sortBy }}
                />
                <SortHeader
                  column="updated"
                  label={t("list.updated")}
                  className="hidden w-24 @4xl:table-cell"
                  {...{ state, direction, sortBy }}
                />
              </tr>
            </thead>
            <tbody>
              {rows.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  project={project}
                  state={state}
                  today={today}
                  now={now}
                  readOnly={readOnly}
                />
              ))}
            </tbody>
          </table>
          {tasks.hasNextPage ? (
            <LoadMore
              onLoad={() => void tasks.fetchNextPage()}
              loading={tasks.isFetchingNextPage}
              shown={rows.length}
              total={count}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}

/** Loads the next page when it scrolls into view; it is also a button, for keyboard users. */
function LoadMore({
  onLoad,
  loading,
  shown,
  total,
}: {
  onLoad: () => void;
  loading: boolean;
  shown: number;
  total: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const load = useRef(onLoad);
  useEffect(() => {
    load.current = onLoad;
  });
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) load.current();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="flex items-center gap-3 border-t border-border px-3 py-2">
      <Button variant="ghost" size="compact" pending={loading} onClick={onLoad}>
        {t("list.showMore")}
      </Button>
      <span className="text-xs text-fg-muted">{t("tasks.showing", { shown, total })}</span>
    </div>
  );
}
