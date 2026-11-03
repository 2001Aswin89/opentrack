"use client";

import {
  closestCorners,
  DndContext,
  MeasuringStrategy,
  pointerWithin,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type CollisionDetection,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { KanbanIcon, PlusIcon } from "@phosphor-icons/react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { errorMessageKey } from "@/client/errors";
import { useRepositories } from "@/client/provider";
import { qk, TASK_QUERY_ROOTS } from "@/client/query";
import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRegion } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { IconButton } from "@/components/ui/tooltip";
import { useCommand } from "@/lib/commands/commands";
import { cn } from "@/lib/cn";
import {
  POINTER_DISTANCE_PX,
  REDUCED_MOTION_QUERY,
  TOUCH_DELAY_MS,
  TOUCH_TOLERANCE_PX,
} from "@/lib/drag";
import { hasFilters, toTaskFilter, type ListState } from "@/lib/nav/list-state";
import type { ProjectView } from "@/lib/nav/routes";
import { t } from "@/lib/i18n";
import { useMediaQuery } from "@/lib/use-media-query";
import { useToday } from "@/lib/use-today";
import type { Status } from "@/shared/schemas/status";
import type { Task, TaskFilter } from "@/shared/schemas/task";

import { useTaskFocusKeys } from "../keyboard-nav";
import { QuickAdd } from "../list/quick-add";
import { LIST_PAGE_SIZE, useBoard } from "../queries";
import { StatusIcon } from "../status-icon";
import { TaskCard } from "../task-card";
import { BoardSkeleton } from "../task-skeletons";

import { boardAnnouncements } from "./announcements";
import { createDragSession } from "./drag-session";
import { BoardCard, type CardMoves } from "./board-card";
import {
  applyMoves,
  createMoveQueue,
  dropIndex,
  findColumn,
  placementOf,
  type ColumnIds,
  type PendingMove,
} from "./dnd";

const PHONE_QUERY = "(max-width: 767px)";
/** Where a card arrives when moved to another column with the keyboard (below the header). */
const KEYBOARD_COLUMN_TOP_OFFSET_PX = 40;

/**
 * What a dragged card is over: with a mouse or finger, the thing under the pointer, preferring a
 * card to the column around it; with the keyboard (no pointer), the closest one.
 */
const collisions: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  if (underPointer.length > 0) {
    const cards = underPointer.filter(
      (collision) =>
        !args.droppableContainers.some(
          (container) => container.id === collision.id && container.data.current?.column === true,
        ),
    );
    return cards.length > 0 ? cards : underPointer;
  }
  return closestCorners(args);
};

type BoardProps = {
  project: ProjectWithStatuses;
  view: ProjectView | undefined;
  state: ListState;
};

/**
 * The board (LLD-frontend 4.4, 6): one column per status, cards dragged with a mouse, a long press
 * or the keyboard, and a "Move" menu as the non-drag way. A move shows at once and is sent through
 * a per-card queue; if it fails, the card goes back and a notification offers Retry.
 */
export function TaskBoard({ project, view, state }: BoardProps) {
  const today = useToday();
  const phone = useMediaQuery(PHONE_QUERY);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const { tasks: taskRepository } = useRepositories();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const readOnly = project.archivedAt !== null;
  const filtered = hasFilters(state);

  const filter = toTaskFilter(state, project.id, today);
  const board = useBoard(project.id, {
    q: filter.q,
    priority: filter.priority,
    labelId: filter.labelId,
    due: filter.due,
    today: filter.today,
  });
  const visible =
    state.status.length > 0
      ? project.statuses.filter((status) => state.status.includes(status.id))
      : project.statuses;

  // More cards loaded per column with "Show more" (statusId -> tasks after the first page).
  const [extra, setExtra] = useState<Record<string, Task[]>>({});
  const [pending, setPending] = useState<PendingMove[]>([]);
  const [queue] = useState(createMoveQueue);
  const [activeId, setActiveId] = useState<string | null>(null);
  // Card order while dragging, before anything is saved: rendered from state, read by drag
  // events from the session (which always has the latest).
  const [preview, setPreview] = useState<ColumnIds | null>(null);
  const [session] = useState(() => createDragSession());
  const [adding, setAdding] = useState<{ statusId: string; request: number } | null>(null);
  const [phoneColumn, setPhoneColumn] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  // While a card is picked up, the arrow keys move it (dnd-kit), not the focus. The session knows
  // at once; state would only after the next render.
  const onTaskKeys = useTaskFocusKeys(boardRef, {
    layout: "board",
    paused: () => session.preview() !== null,
  });

  const sensors = useSensors(
    // Mouse, not Pointer: touch also fires pointer events, which would start a drag before the
    // long press that touch needs (dnd-kit's advice for using both).
    useSensor(MouseSensor, { activationConstraint: { distance: POINTER_DISTANCE_PX } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DELAY_MS, tolerance: TOUCH_TOLERANCE_PX },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: (event, args) => {
        // Left and right go to the neighbouring column; up and down move within a column.
        const step = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
        if (step === 0) return sortableKeyboardCoordinates(event, args);
        event.preventDefault();
        const order = session.columnOrder();
        const current = findColumn(session.preview() ?? {}, String(args.active));
        const next = order[order.indexOf(current ?? "") + step];
        const rect = next ? args.context.droppableRects.get(next) : undefined;
        if (!rect || !args.context.collisionRect) return undefined;
        // The top of that column, so the card lands first in it.
        return {
          x: rect.left + rect.width / 2 - args.context.collisionRect.width / 2,
          y: rect.top + KEYBOARD_COLUMN_TOP_OFFSET_PX,
        };
      },
      // Enter opens the card (it is a link); Space picks it up.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const visibleOrder = visible.map((status) => status.id).join(",");
  useEffect(() => {
    session.setColumnOrder(visibleOrder.split(","));
  }, [session, visibleOrder]);

  const firstStatus = visible[0];
  const startAdding = (statusId: string) => {
    setPhoneColumn(statusId);
    setAdding((current) => ({ statusId, request: (current?.request ?? 0) + 1 }));
  };
  useCommand(
    "new-task",
    () => {
      if (firstStatus) startAdding(firstStatus.id);
    },
    !readOnly && firstStatus !== undefined,
  );

  if (board.isPending) {
    return (
      <LoadingRegion label={t("tasks.loading")}>
        <BoardSkeleton />
      </LoadingRegion>
    );
  }
  if (board.isError) {
    return <LoadError error={board.error} onRetry={() => board.refetch()} />;
  }

  // A project with no tasks at all says so and offers the first one (S46-01); the columns stay
  // below it, so the board's shape is already there.
  const projectEmpty = !filtered && board.data.columns.every((column) => column.count === 0);

  // Cards as loaded, then pending moves on top (optimistic), then the drag preview.
  const loaded: Record<string, Task[]> = {};
  const loadedCounts: Record<string, number> = {};
  for (const column of board.data.columns) {
    const more = (extra[column.statusId] ?? []).filter(
      (task) => !column.tasks.some((first) => first.id === task.id),
    );
    loaded[column.statusId] = [...column.tasks, ...more];
    loadedCounts[column.statusId] = column.count;
  }
  const shown = applyMoves(loaded, loadedCounts, pending);
  const ids: ColumnIds = Object.fromEntries(
    Object.entries(shown.columns).map(([statusId, cards]) => [statusId, cards.map((c) => c.id)]),
  );
  const columnIds = preview ?? ids;
  const byId = new Map(
    Object.values(shown.columns)
      .flat()
      .map((task) => [task.id, task]),
  );
  const statusName = (statusId: string) =>
    project.statuses.find((s) => s.id === statusId)?.name ?? "";
  const snapshot = {
    columns: columnIds,
    keyOf: (id: string) => byId.get(id)?.key ?? id,
    statusName,
  };

  const refresh = () =>
    Promise.all(
      TASK_QUERY_ROOTS.map((root) => queryClient.invalidateQueries({ queryKey: [root] })),
    );

  function send(taskId: string, toStatusId: string, index: number) {
    const placement = placementOf(ids, taskId, toStatusId, index);
    if (placement.noop) return;
    const move: PendingMove = { taskId, toStatusId, index };
    setPending((current) => [...current, move]);
    const done = () => setPending((current) => current.filter((m) => m !== move));
    void queue
      .run(taskId, () =>
        taskRepository.move(taskId, {
          statusId: placement.statusId,
          afterId: placement.afterId,
          beforeId: placement.beforeId,
        }),
      )
      .then(async () => {
        await refresh();
        done();
      })
      .catch((error: unknown) => {
        done();
        void refresh();
        toast({
          title: t(errorMessageKey(error)),
          tone: "danger",
          action: { label: t("common.retry"), onClick: () => send(taskId, toStatusId, index) },
        });
      });
  }

  const movesFor = (task: Task): CardMoves => {
    const column = ids[task.statusId] ?? [];
    const index = column.indexOf(task.id);
    return {
      toStatus: (statusId) => send(task.id, statusId, (ids[statusId] ?? []).length),
      up: filtered || index <= 0 ? undefined : () => send(task.id, task.statusId, index - 1),
      down:
        filtered || index < 0 || index >= column.length - 1
          ? undefined
          : () => send(task.id, task.statusId, index + 1),
    };
  };

  function showPreview(next: ColumnIds) {
    session.setPreview(next);
    setPreview(next);
  }

  function onDragStart(event: DragStartEvent) {
    session.start(ids);
    setActiveId(String(event.active.id));
    setPreview(ids);
  }

  /**
   * Crossing into another column moves the card there in the preview: after the card it is over
   * once it is fully below it, otherwise before (dnd-kit's multi-column pattern). Order within a
   * column is settled on drop, as the sortable shows it.
   */
  function onDragOver({ active, over }: DragOverEvent) {
    const current = session.preview();
    if (!over || !current) return;
    const activeKey = String(active.id);
    const overKey = String(over.id);
    const from = findColumn(current, activeKey);
    const to = current[overKey] ? overKey : findColumn(current, overKey);
    if (!from || !to) return;
    const target = (current[to] ?? []).filter((id) => id !== activeKey);
    const dragged = active.rect.current.translated;
    if (from === to) {
      // Over the empty space below a column's last card: the card goes last.
      if (filtered || overKey !== to || !dragged || !belowLastCard(target, dragged)) return;
      if ((current[to] ?? []).at(-1) === activeKey) return;
      showPreview({ ...current, [to]: [...target, activeKey] });
      return;
    }
    const overIndex = target.indexOf(overKey);
    const below = dragged !== null && dragged.top > over.rect.top + over.rect.height;
    const at = overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length;
    showPreview({
      ...current,
      [from]: (current[from] ?? []).filter((id) => id !== activeKey),
      [to]: [...target.slice(0, at), activeKey, ...target.slice(at)],
    });
  }

  /** Whether the dragged card's middle is below the middle of the column's last card. */
  function belowLastCard(column: readonly string[], dragged: { top: number; height: number }) {
    const last = column.at(-1);
    const key = last ? byId.get(last)?.key : undefined;
    const element = key ? document.querySelector(`[data-task-link="${key}"]`) : null;
    if (!element) return true;
    const rect = element.getBoundingClientRect();
    return dragged.top + dragged.height / 2 > rect.top + rect.height / 2;
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const current = session.end();
    setActiveId(null);
    setPreview(null);
    if (!over || !current) return;
    const taskId = String(active.id);
    const from = findColumn(ids, taskId);
    const to = findColumn(current, taskId);
    if (!from || !to) return;
    // With filters on, a move between columns goes to the end of the target column, and the
    // order inside a column stays (LLD-frontend 4.4).
    if (filtered) {
      if (to !== from) send(taskId, to, (ids[to] ?? []).length);
      return;
    }
    send(taskId, to, dropIndex(current[to] ?? [], taskId, String(over.id)));
  }

  const activeTask = activeId ? byId.get(activeId) : undefined;
  const columns = phone
    ? visible.filter((status) => status.id === (phoneColumn ?? firstStatus?.id))
    : visible;

  return (
    // Fills the page's height, so the board's scrollbar sits at the bottom of the window (S20-14).
    <div className="flex flex-1 flex-col gap-3">
      {filtered && !readOnly ? (
        <p className="text-xs text-fg-muted">{t("board.filteredHint")}</p>
      ) : null}
      {projectEmpty ? (
        <EmptyState
          icon={<KanbanIcon />}
          heading={t("list.emptyHeading")}
          body={t(readOnly ? "list.emptyBodyReadOnly" : "board.emptyBody")}
          actions={
            readOnly || !firstStatus ? undefined : (
              <Button onClick={() => startAdding(firstStatus.id)}>
                <PlusIcon aria-hidden className="size-4" />
                {t("quickAdd.newTask")}
              </Button>
            )
          }
        />
      ) : null}
      {phone ? (
        <ColumnSwitcher
          statuses={visible}
          counts={shown.counts}
          selected={phoneColumn ?? firstStatus?.id}
          onSelect={setPhoneColumn}
        />
      ) : null}
      <DndContext
        sensors={sensors}
        collisionDetection={collisions}
        // Columns change size while a card moves between them; measure them as they are.
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          session.cancel();
          setPreview(null);
        }}
        accessibility={{
          announcements: boardAnnouncements(() => ({
            ...snapshot,
            columns: session.shown(ids),
          })),
          screenReaderInstructions: { draggable: t("board.instructions") },
        }}
      >
        <div
          ref={boardRef}
          role="region"
          aria-label={t("project.viewBoard")}
          tabIndex={0}
          onKeyDown={onTaskKeys}
          className="relative -mx-4 flex flex-1 items-start gap-3 overflow-x-auto overscroll-x-contain px-4 pb-3 [touch-action:pan-x_pan-y] sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
        >
          {columns.map((status) => (
            <BoardColumn
              key={status.id}
              status={status}
              project={project}
              view={view}
              state={state}
              phone={phone}
              cardIds={columnIds[status.id] ?? []}
              byId={byId}
              count={shown.counts[status.id] ?? 0}
              loadedCount={(loaded[status.id] ?? []).length}
              nextCursor={
                board.data.columns.find((c) => c.statusId === status.id)?.nextCursor ?? null
              }
              filter={{ ...filter, statusId: status.id, sort: "board" }}
              onMore={(tasks) => setExtra((current) => ({ ...current, [status.id]: tasks }))}
              today={today}
              readOnly={readOnly}
              reducedMotion={reducedMotion}
              movesFor={movesFor}
              wasDragging={session.endedJustNow}
              addRequest={adding?.statusId === status.id ? adding.request : 0}
              onAdd={() => startAdding(status.id)}
              onCancelAdd={() => setAdding(null)}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={reducedMotion ? null : undefined}>
          {activeTask ? (
            <div className="scale-[1.02] rounded-card shadow-2">
              <TaskCard
                task={activeTask}
                today={today}
                done={
                  project.statuses.find((s) => s.id === activeTask.statusId)?.category === "done"
                }
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {phone && firstStatus && !readOnly ? (
        <QuickAdd
          variant="bar"
          projectId={project.id}
          statusId={phoneColumn ?? firstStatus.id}
          label={t("quickAdd.addTo", {
            status: statusName(phoneColumn ?? firstStatus.id),
          })}
        />
      ) : null}
    </div>
  );
}

/** Phones show one column at a time (DESIGN.md 6.2); this chooses which. */
function ColumnSwitcher({
  statuses,
  counts,
  selected,
  onSelect,
}: {
  statuses: Status[];
  counts: Record<string, number>;
  selected: string | undefined;
  onSelect: (statusId: string) => void;
}) {
  const choose = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = statuses.findIndex((s) => s.id === selected);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const next = statuses[index + step];
    if (step && next) {
      event.preventDefault();
      onSelect(next.id);
      document.getElementById(`column-tab-${next.id}`)?.focus();
    }
  };
  return (
    <div
      role="tablist"
      aria-label={t("board.columns")}
      onKeyDown={choose}
      className="flex gap-1 overflow-x-auto rounded-control border border-border-strong bg-surface p-0.5"
    >
      {statuses.map((status) => {
        const active = status.id === selected;
        return (
          <button
            key={status.id}
            id={`column-tab-${status.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`column-${status.id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(status.id)}
            className={cn(
              "inline-flex h-(--size-control-compact) shrink-0 items-center gap-1.5 rounded-chip px-2.5 text-sm",
              active ? "bg-surface-muted text-fg" : "text-fg-secondary",
            )}
          >
            <StatusIcon category={status.category} />
            {status.name}
            <span className="text-xs text-fg-muted tabular-nums">{counts[status.id] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}

function BoardColumn({
  status,
  project,
  view,
  state,
  phone,
  cardIds,
  byId,
  count,
  loadedCount,
  nextCursor,
  filter,
  onMore,
  today,
  readOnly,
  reducedMotion,
  movesFor,
  wasDragging,
  addRequest,
  onAdd,
  onCancelAdd,
}: {
  status: Status;
  project: ProjectWithStatuses;
  view: ProjectView | undefined;
  state: ListState;
  phone: boolean;
  cardIds: string[];
  byId: Map<string, Task>;
  count: number;
  loadedCount: number;
  nextCursor: string | null;
  filter: TaskFilter;
  onMore: (tasks: Task[]) => void;
  today: string;
  readOnly: boolean;
  reducedMotion: boolean;
  movesFor: (task: Task) => CardMoves;
  wasDragging: () => boolean;
  addRequest: number;
  onAdd: () => void;
  onCancelAdd: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id, data: { column: true } });
  const headingId = useId();
  // Cancelling quick add returns focus to the column's add button (S44-01).
  const addButton = useRef<HTMLButtonElement>(null);
  const done = status.category === "done";
  const cards = cardIds.flatMap((id) => {
    const task = byId.get(id);
    return task ? [task] : [];
  });

  return (
    <section
      ref={setNodeRef}
      id={`column-${status.id}`}
      role={phone ? "tabpanel" : undefined}
      aria-labelledby={headingId}
      className={cn(
        "flex shrink-0 flex-col gap-2 rounded-card bg-surface-muted p-2",
        // Columns share the width, between a minimum and a maximum (S20-14).
        phone ? "w-full" : "max-w-(--width-column-max) min-w-(--width-column-min) flex-1",
        isOver && "outline-2 outline-accent outline-dashed",
      )}
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 id={headingId} className="flex min-w-0 items-center gap-2 text-sm font-medium text-fg">
          <StatusIcon category={status.category} />
          <span className="sr-only">{t("tasks.statusCount", { status: status.name, count })}</span>
          <span aria-hidden className="truncate">
            {status.name}
          </span>
          <span aria-hidden className="text-xs font-normal text-fg-muted tabular-nums">
            {count}
          </span>
        </h2>
        {readOnly ? null : (
          <IconButton
            ref={addButton}
            label={t("quickAdd.addTo", { status: status.name })}
            icon={<PlusIcon />}
            onClick={onAdd}
          />
        )}
      </div>
      {addRequest ? (
        <QuickAdd
          projectId={project.id}
          statusId={status.id}
          label={t("quickAdd.addTo", { status: status.name })}
          focusRequest={addRequest}
          onCancel={() => {
            onCancelAdd();
            addButton.current?.focus();
          }}
        />
      ) : null}
      {cards.length === 0 ? (
        <p className="px-1 text-xs text-fg-muted">{t("tasks.emptyStatus")}</p>
      ) : null}
      <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
        <ul data-task-column={status.id} className="flex min-h-16 flex-col gap-2">
          {cards.map((task) => (
            <BoardCard
              key={task.id}
              task={task}
              project={project}
              view={view}
              state={state}
              today={today}
              done={done}
              disabled={readOnly}
              moves={movesFor(task)}
              reducedMotion={reducedMotion}
              wasDragging={wasDragging}
            />
          ))}
        </ul>
      </SortableContext>
      {nextCursor ? (
        <ShowMore
          filter={filter}
          cursor={nextCursor}
          onLoaded={onMore}
          shown={loadedCount}
          total={count}
        />
      ) : null}
    </section>
  );
}

/** The rest of a column, a page at a time, after the first 30 cards (LLD-frontend 4.4). */
function ShowMore({
  filter,
  cursor,
  onLoaded,
  shown,
  total,
}: {
  filter: TaskFilter;
  cursor: string;
  onLoaded: (tasks: Task[]) => void;
  shown: number;
  total: number;
}) {
  const { tasks } = useRepositories();
  const [requested, setRequested] = useState(false);
  const more = useInfiniteQuery({
    queryKey: qk.tasks({ ...filter, column: true, from: cursor }),
    queryFn: ({ pageParam }) => tasks.list(filter, { cursor: pageParam, limit: LIST_PAGE_SIZE }),
    initialPageParam: cursor,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: requested,
  });
  // Report loaded pages to the board, which shows them and moves them like any other card.
  const report = useRef(onLoaded);
  useEffect(() => {
    report.current = onLoaded;
  });
  useEffect(() => {
    if (more.data) report.current(more.data.pages.flatMap((page) => page.data));
  }, [more.data]);
  const hasMore = !requested || more.hasNextPage;
  if (!hasMore) return null;
  return (
    <div className="flex items-center gap-2 px-1">
      <Button
        variant="ghost"
        size="compact"
        pending={more.isFetching}
        onClick={() => (requested ? void more.fetchNextPage() : setRequested(true))}
      >
        {t("list.showMore")}
      </Button>
      <span className="text-xs text-fg-muted">{t("tasks.showing", { shown, total })}</span>
    </div>
  );
}
