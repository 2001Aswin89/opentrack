"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretDownIcon,
  CaretRightIcon,
  FunnelSimpleIcon,
  ListBulletsIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRegion } from "@/components/ui/skeleton";
import { IconButton } from "@/components/ui/tooltip";
import { useCommand } from "@/lib/commands/commands";
import { cn } from "@/lib/cn";
import {
  DEFAULT_SORT,
  hasFilters,
  NO_FILTERS,
  toTaskFilter,
  type ListState,
  type SortDirection,
} from "@/lib/nav/list-state";
import { t, type MessageKey } from "@/lib/i18n";
import { useToday } from "@/lib/use-today";
import type { Status } from "@/shared/schemas/status";
import {
  PRIORITIES,
  type Priority,
  type TaskCounts,
  type TaskFilter,
  type Task,
  type TaskSort,
} from "@/shared/schemas/task";

import { focusedTask, taskRowOf, useTaskFocusKeys } from "../keyboard-nav";
import { PriorityIcon, priorityName } from "../priority";
import { useBoard, useStatusTasks, useTaskCounts } from "../queries";
import { StatusIcon } from "../status-icon";
import { ListSkeleton } from "../task-skeletons";

import { BulkBar } from "./bulk-bar";
import { useHiddenColumns, type ListColumn } from "./list-columns";
import { ListOptions } from "./list-options";
import { QuickAdd } from "./quick-add";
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

/** One group of the list: a status, a priority, or everything (LLD-frontend 4.3). */
type GroupSpec = {
  /** Also the id kept in `collapsed`: a status id, "priority-4", or "all". */
  id: string;
  name: string;
  icon: ReactNode;
  count: number;
  filter: TaskFilter;
  /** Quick add in this group: the status and priority the new task gets, and the field's name. */
  add: { statusId: string; priority?: Priority; label: string };
};

const PRIORITIES_HIGH_FIRST = [...PRIORITIES].reverse();

/** The tasks ticked for bulk actions (S56-01), by id, in the order they were ticked. */
type Selection = ReadonlyMap<string, Task>;
type SelectTasks = (tasks: readonly Task[], checked: boolean) => void;
/** A quick add field's text and its setter, as `useState` gives them. */
type Draft = [string, Dispatch<SetStateAction<string>>];
const NO_SELECTION: Selection = new Map();

/**
 * The list view (LLD-frontend 4.3): tasks grouped by status, priority or not at all, sortable,
 * filtered, edited in place, with quick add at the top of each group (4.6).
 */
export function TaskList({ project, state, onStateChange }: ListProps) {
  const today = useToday();
  const [now] = useState(() => new Date());
  const readOnly = project.archivedAt !== null;
  const filter = toTaskFilter(state, project.id, today);
  const board = useBoard(project.id, {
    q: filter.q,
    priority: filter.priority,
    labelId: filter.labelId,
    due: filter.due,
    today: filter.today,
  });
  const byPriority = useTaskCounts(filter, "priority", state.group === "priority");
  const [hidden, setShown] = useHiddenColumns(project.id);
  const visible =
    state.status.length > 0
      ? project.statuses.filter((status) => state.status.includes(status.id))
      : project.statuses;
  const firstStatus = visible[0] ?? project.statuses[0];
  const counts = new Map(board.data?.columns.map((column) => [column.statusId, column.count]));
  const total = visible.reduce((sum, status) => sum + (counts.get(status.id) ?? 0), 0);
  const groups = firstStatus
    ? groupsFor(state, visible, filter, firstStatus, counts, byPriority.data ?? {}, total)
    : [];

  // Which group shows quick add, and a counter that asks it to take focus.
  const [adding, setAdding] = useState<{ groupId: string; request: number } | null>(null);
  // What each group's quick add holds, kept here so it outlives the field: the empty list's quick
  // add is replaced by the group's own when the first task arrives (S60-01).
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  const draftFor = (groupId: string): Draft => [
    drafts[groupId] ?? "",
    (next) =>
      setDrafts((all) => ({
        ...all,
        [groupId]: typeof next === "function" ? next(all[groupId] ?? "") : next,
      })),
  ];
  // The empty list's New task button, where focus goes back after cancelling (S44-01).
  const newTaskButton = useRef<HTMLButtonElement>(null);
  const startAdding = (groupId: string) => {
    if (state.collapsed.includes(groupId)) {
      onStateChange({ ...state, collapsed: state.collapsed.filter((id) => id !== groupId) });
    }
    setAdding((current) => ({ groupId, request: (current?.request ?? 0) + 1 }));
  };
  // New task (c) adds to the first group; grouped by priority, to "No priority".
  const defaultGroup = groups.find((group) => group.id === "priority-0") ?? groups[0];
  useCommand(
    "new-task",
    () => {
      if (defaultGroup) startAdding(defaultGroup.id);
    },
    !readOnly && defaultGroup !== undefined,
  );
  const listRef = useRef<HTMLDivElement>(null);
  const onTaskKeys = useTaskFocusKeys(listRef, { layout: "list" });

  // Kept with its project, so another project's list starts with nothing selected.
  const [picked, setPicked] = useState<{ projectId: string; tasks: Selection }>({
    projectId: project.id,
    tasks: NO_SELECTION,
  });
  const selection = picked.projectId === project.id && !readOnly ? picked.tasks : NO_SELECTION;
  const projectId = project.id;
  const selectTasks = useCallback<SelectTasks>(
    (tasks, checked) =>
      setPicked((current) => {
        const next = new Map(current.projectId === projectId ? current.tasks : NO_SELECTION);
        for (const task of tasks) {
          if (checked) next.set(task.id, task);
          else next.delete(task.id);
        }
        return { projectId, tasks: next };
      }),
    [projectId],
  );
  const clearSelection = () => setPicked({ projectId, tasks: NO_SELECTION });
  // x ticks or unticks the focused task's checkbox, as a click would (S57-02).
  useCommand(
    "select-task",
    () => {
      const root = listRef.current;
      const link = root ? focusedTask(root) : null;
      const box = link
        ? taskRowOf(link)?.querySelector<HTMLInputElement>('input[type="checkbox"]')
        : null;
      box?.click();
    },
    !readOnly,
  );

  if (board.isPending || (state.group === "priority" && byPriority.isPending)) {
    return (
      <LoadingRegion label={t("tasks.loading")}>
        <ListSkeleton />
      </LoadingRegion>
    );
  }
  if (board.isError) {
    return <LoadError error={board.error} onRetry={() => board.refetch()} />;
  }

  const bottomBar =
    readOnly || !firstStatus ? null : (
      <QuickAdd
        variant="bar"
        projectId={project.id}
        statusId={firstStatus.id}
        label={t("quickAdd.addTo", { status: firstStatus.name })}
      />
    );

  if (total === 0 && hasFilters(state)) {
    return (
      <EmptyState
        icon={<FunnelSimpleIcon />}
        heading={t("filters.noMatchHeading")}
        body={t("filters.noMatchBody")}
        actions={
          <Button variant="secondary" onClick={() => onStateChange({ ...state, ...NO_FILTERS })}>
            {t("filters.clear")}
          </Button>
        }
      />
    );
  }
  if (total === 0) {
    const first = defaultGroup;
    const cancelFirst = () => {
      setAdding(null);
      newTaskButton.current?.focus();
    };
    return (
      <div className="flex flex-col gap-3 pb-20 md:pb-0">
        <EmptyState
          icon={<ListBulletsIcon />}
          heading={t("list.emptyHeading")}
          body={t(readOnly ? "list.emptyBodyReadOnly" : "list.emptyBody")}
          actions={
            readOnly || !first ? undefined : (
              <Button ref={newTaskButton} onClick={() => startAdding(first.id)}>
                <PlusIcon aria-hidden className="size-4" />
                {t("quickAdd.newTask")}
              </Button>
            )
          }
        />
        {adding && first ? (
          <QuickAdd
            projectId={project.id}
            statusId={first.add.statusId}
            priority={first.add.priority}
            label={first.add.label}
            focusRequest={adding.request}
            draft={draftFor(first.id)}
            onCancel={cancelFirst}
          />
        ) : null}
        {bottomBar}
      </div>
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
    <div
      ref={listRef}
      onKeyDown={onTaskKeys}
      className="@container flex flex-col gap-6 pb-20 md:pb-0"
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-2 text-sm text-fg-secondary",
          // On phones the view options are in the filter sheet (S17-01).
          state.sort === DEFAULT_SORT && "max-md:hidden",
        )}
      >
        <div className="contents max-md:hidden">
          <ListOptions
            state={state}
            onStateChange={onStateChange}
            hidden={hidden}
            setShown={setShown}
          />
        </div>
        {state.sort !== DEFAULT_SORT ? (
          <>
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
          </>
        ) : null}
      </div>
      {groups.map((group) => (
        <TaskGroup
          key={group.id}
          project={project}
          group={group}
          state={state}
          onStateChange={onStateChange}
          direction={direction}
          sortBy={sortBy}
          hidden={hidden}
          today={today}
          now={now}
          readOnly={readOnly}
          addRequest={adding?.groupId === group.id ? adding.request : 0}
          onAdd={() => startAdding(group.id)}
          onCancelAdd={() => setAdding(null)}
          draft={draftFor(group.id)}
          selection={selection}
          selectTasks={readOnly ? undefined : selectTasks}
        />
      ))}
      {selection.size > 0 ? (
        <BulkBar project={project} selected={[...selection.values()]} onClear={clearSelection} />
      ) : null}
      {bottomBar}
    </div>
  );
}

/** The groups for the chosen grouping (S11-01 to S11-04). */
function groupsFor(
  state: ListState,
  visible: Status[],
  filter: TaskFilter,
  firstStatus: Status,
  statusCounts: ReadonlyMap<string, number>,
  priorityCounts: TaskCounts,
  total: number,
): GroupSpec[] {
  if (state.group === "status") {
    return visible.map((status) => ({
      id: status.id,
      name: status.name,
      icon: <StatusIcon category={status.category} />,
      count: statusCounts.get(status.id) ?? 0,
      filter: { ...filter, statusId: status.id },
      add: { statusId: status.id, label: t("quickAdd.addTo", { status: status.name }) },
    }));
  }
  if (state.group === "priority") {
    return PRIORITIES_HIGH_FIRST.filter(
      (priority) => state.priority.length === 0 || state.priority.includes(priority),
    ).map((priority) => {
      const name = t(priorityName(priority));
      return {
        id: `priority-${priority}`,
        name,
        icon: <PriorityIcon priority={priority} />,
        count: priorityCounts[String(priority)] ?? 0,
        filter: { ...filter, priority: [priority] },
        add: {
          statusId: firstStatus.id,
          priority,
          label: t("quickAdd.addWithPriority", { priority: name }),
        },
      };
    });
  }
  return [
    {
      id: "all",
      name: t("list.allTasks"),
      icon: <ListBulletsIcon aria-hidden className="size-4 text-fg-muted" />,
      count: total,
      filter,
      add: { statusId: firstStatus.id, label: t("quickAdd.addToList") },
    },
  ];
}

/** "Group by" and "Columns" menus (S11-01, S11-05). */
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
    <div
      role="columnheader"
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : undefined}
      className={cn("shrink-0 px-1.5 py-1.5 text-start font-medium", className)}
    >
      <button
        type="button"
        onClick={() => sortBy(column)}
        className="inline-flex h-(--size-control-compact) items-center gap-1 rounded-control px-1.5 transition-feedback hover:bg-surface hover:text-fg"
      >
        {label}
        {active ? <Arrow aria-hidden className="size-3" /> : null}
      </button>
    </div>
  );
}

function TaskGroup({
  project,
  group,
  state,
  onStateChange,
  direction,
  sortBy,
  hidden,
  today,
  now,
  readOnly,
  addRequest,
  onAdd,
  onCancelAdd,
  selection,
  selectTasks,
  draft,
}: ListProps & {
  group: GroupSpec;
  hidden: ReadonlySet<ListColumn>;
  direction: SortDirection;
  sortBy: (column: string) => void;
  today: string;
  now: Date;
  readOnly: boolean;
  /** Non-zero while this group shows quick add; changes when focus is asked for. */
  addRequest: number;
  onAdd: () => void;
  onCancelAdd: () => void;
  selection: Selection;
  /** Absent in an archived project, which has no selection. */
  selectTasks?: SelectTasks;
  /** The quick add's text, kept by the list (S60-01). */
  draft: Draft;
}) {
  const { count } = group;
  const collapsed = state.collapsed.includes(group.id);
  // Cancelling quick add returns focus to the button beside it (S44-01).
  const addButton = useRef<HTMLButtonElement>(null);
  const tasks = useStatusTasks(group.filter, !collapsed && count > 0);
  // Rows follow a new page or a new list state (a search, an opened task) in a render that gives
  // way to typing and scrolling, rather than in one long block (docs/PERFORMANCE.md, S15-02).
  // The first rows show at once.
  const shown = useDeferredValue(tasks.data) ?? tasks.data;
  const rowState = useDeferredValue(state);
  const rows = shown?.pages.flatMap((page) => page.data) ?? [];
  const tableId = `group-${group.id}`;
  const headingId = `group-heading-${group.id}`;
  const show = (column: ListColumn) => !hidden.has(column);
  const onSelect = useCallback(
    (task: Task, checked: boolean) => selectTasks?.([task], checked),
    [selectTasks],
  );
  const pickedHere = rows.filter((task) => selection.has(task.id)).length;

  const toggle = () =>
    onStateChange({
      ...state,
      collapsed: collapsed
        ? state.collapsed.filter((id) => id !== group.id)
        : [...state.collapsed, group.id],
    });

  const Caret = collapsed ? CaretRightIcon : CaretDownIcon;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-sm font-medium text-fg">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-controls={tableId}
            className="-ms-1.5 inline-flex h-(--size-control-compact) items-center gap-2 rounded-control px-1.5 transition-feedback hover:bg-surface-muted"
          >
            <Caret aria-hidden className="size-3.5 text-fg-muted" />
            {group.icon}
            {/* One name for screen readers ("Backlog, 2"); the visible parts are hidden from them. */}
            <span className="sr-only">{t("tasks.statusCount", { status: group.name, count })}</span>
            <span aria-hidden>{group.name}</span>
            <span aria-hidden className="text-xs font-normal text-fg-muted tabular-nums">
              {count}
            </span>
          </button>
        </h2>
        {readOnly ? null : (
          <IconButton ref={addButton} label={group.add.label} icon={<PlusIcon />} onClick={onAdd} />
        )}
      </div>
      {addRequest && !collapsed ? (
        <QuickAdd
          projectId={project.id}
          statusId={group.add.statusId}
          priority={group.add.priority}
          label={group.add.label}
          focusRequest={addRequest}
          draft={draft}
          onCancel={() => {
            onCancelAdd();
            addButton.current?.focus();
          }}
        />
      ) : null}
      {collapsed ? null : count === 0 ? (
        <p id={tableId} className="text-xs text-fg-muted">
          {t("tasks.emptyStatus")}
        </p>
      ) : tasks.isPending ? (
        <LoadingRegion label={t("tasks.loading")} className="rounded-card border border-border">
          <ListSkeleton />
        </LoadingRegion>
      ) : tasks.isError ? (
        <LoadError error={tasks.error} onRetry={() => tasks.refetch()} />
      ) : (
        <div id={tableId} className="rounded-card border border-border bg-surface">
          {/*
            An ARIA table of rows, not <table>: a row then gets content-visibility (layout and paint
            are skipped off screen), which table rows cannot have. Appending a page to a long
            <table> lays out and paints all of it again (docs/PERFORMANCE.md, S15-02).
          */}
          <div role="table" aria-label={t("tasks.statusCount", { status: group.name, count })}>
            <div role="rowgroup" className="text-xs text-fg-muted">
              <div role="row" className="flex items-center rounded-t-card bg-surface-muted">
                {selectTasks ? (
                  <div
                    role="columnheader"
                    className="flex w-9 shrink-0 items-center justify-center ps-1.5"
                  >
                    <GroupCheckbox
                      label={t("bulk.selectGroup", { group: group.name })}
                      state={
                        pickedHere === 0 ? "none" : pickedHere === rows.length ? "all" : "some"
                      }
                      onChange={(checked) => selectTasks(rows, checked)}
                    />
                  </div>
                ) : null}
                {show("key") ? (
                  <div
                    role="columnheader"
                    className="hidden w-20 shrink-0 px-3 py-1.5 text-start font-medium @2xl:block"
                  >
                    {t("list.key")}
                  </div>
                ) : null}
                <div
                  role="columnheader"
                  className="min-w-0 flex-1 px-3 py-1.5 text-start font-medium"
                >
                  {t("list.title")}
                </div>
                {show("status") ? (
                  <div
                    role="columnheader"
                    className="hidden w-36 shrink-0 px-3 py-1.5 text-start font-medium @2xl:block"
                  >
                    {t("task.status")}
                  </div>
                ) : null}
                {show("priority") ? (
                  <SortHeader
                    column="priority"
                    label={t("task.priorityLabel")}
                    className="w-12 @2xl:w-32"
                    {...{ state, direction, sortBy }}
                  />
                ) : null}
                {show("assignee") ? (
                  <div
                    role="columnheader"
                    className="hidden w-36 shrink-0 px-3 py-1.5 text-start font-medium @4xl:block"
                  >
                    {t("task.assignee")}
                  </div>
                ) : null}
                {show("due") ? (
                  <SortHeader
                    column="due"
                    label={t("task.dueDate")}
                    className="w-20 @2xl:w-40"
                    {...{ state, direction, sortBy }}
                  />
                ) : null}
                {show("updated") ? (
                  <SortHeader
                    column="updated"
                    label={t("list.updated")}
                    className="hidden w-28 @5xl:block"
                    {...{ state, direction, sortBy }}
                  />
                ) : null}
              </div>
            </div>
            <div role="rowgroup">
              {rows.map((task) => (
                <TaskRow
                  key={task.id}
                  hidden={hidden}
                  task={task}
                  project={project}
                  state={rowState}
                  today={today}
                  now={now}
                  readOnly={readOnly}
                  checked={selection.has(task.id)}
                  onSelect={selectTasks ? onSelect : undefined}
                />
              ))}
            </div>
          </div>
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

/** Selects or clears every task shown in a group; mixed when only some are selected (S56-01). */
function GroupCheckbox({
  label,
  state,
  onChange,
}: {
  label: string;
  state: "none" | "some" | "all";
  onChange: (checked: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === "some";
  }, [state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={state === "all"}
      onChange={() => onChange(state !== "all")}
      aria-label={label}
    />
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
