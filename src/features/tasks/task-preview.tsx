"use client";

import { useId } from "react";

import type { ProjectWithStatuses } from "@/client/repositories";
import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";
import type { ProjectView } from "@/lib/nav/routes";
import { useToday } from "@/lib/use-today";
import type { Status } from "@/shared/schemas/status";
import type { BoardColumn } from "@/shared/schemas/task";

import { useBoard } from "./queries";
import { StatusIcon } from "./status-icon";
import { TaskCard, TaskMeta } from "./task-card";

type Column = BoardColumn & { status: Status };

const SKELETON_COLUMNS = 3;

/**
 * Read-only view of a project's tasks by status, so the sample data is visible before the real
 * list (M1 step 4) and board (step 6) exist.
 */
export function TaskPreview({
  project,
  view,
}: {
  project: ProjectWithStatuses;
  view: ProjectView;
}) {
  const board = useBoard(project.id);
  const today = useToday();

  if (board.isPending) {
    return (
      <LoadingRegion label={t("tasks.loading")} className="flex gap-3">
        {Array.from({ length: SKELETON_COLUMNS }, (_, i) => (
          <Skeleton key={i} className="h-40 w-(--width-column) shrink-0" />
        ))}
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

  const columns = board.data.columns.flatMap((column) => {
    const status = project.statuses.find((s) => s.id === column.statusId);
    return status ? [{ ...column, status }] : [];
  });

  return view === "board" ? (
    <BoardPreview columns={columns} today={today} />
  ) : (
    <ListPreview columns={columns} today={today} />
  );
}

function ColumnHeading({ column, id }: { column: Column; id: string }) {
  return (
    <h2 id={id} className="flex items-center gap-2 text-sm font-medium text-fg">
      <StatusIcon category={column.status.category} />
      <span className="sr-only">
        {t("tasks.statusCount", { status: column.status.name, count: column.count })}
      </span>
      <span aria-hidden className="min-w-0 truncate">
        {column.status.name}
      </span>
      <span aria-hidden className="text-xs text-fg-muted">
        {column.count}
      </span>
    </h2>
  );
}

function MoreNote({ column }: { column: Column }) {
  if (column.nextCursor === null) return null;
  return (
    <p className="px-1 text-xs text-fg-muted">
      {t("tasks.showing", { shown: column.tasks.length, total: column.count })}
    </p>
  );
}

function BoardPreview({ columns, today }: { columns: Column[]; today: string }) {
  const baseId = useId();
  return (
    <div
      role="region"
      aria-label={t("project.viewBoard")}
      tabIndex={0}
      // relative: keeps screen-reader-only text in hidden columns from widening the page
      className="relative -mx-4 flex items-start gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6"
    >
      {columns.map((column) => {
        const headingId = `${baseId}-${column.statusId}`;
        const done = column.status.category === "done";
        return (
          <section
            key={column.statusId}
            aria-labelledby={headingId}
            className="flex w-(--width-column) shrink-0 flex-col gap-2 rounded-card bg-surface-muted p-2"
          >
            <div className="px-1 py-1">
              <ColumnHeading column={column} id={headingId} />
            </div>
            {column.tasks.length === 0 ? (
              <p className="px-1 pb-2 text-xs text-fg-muted">{t("tasks.emptyStatus")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {column.tasks.map((task) => (
                  <li key={task.id}>
                    <TaskCard task={task} today={today} done={done} />
                  </li>
                ))}
              </ul>
            )}
            <MoreNote column={column} />
          </section>
        );
      })}
    </div>
  );
}

function ListPreview({ columns, today }: { columns: Column[]; today: string }) {
  const baseId = useId();
  return (
    <div className="flex flex-col gap-6">
      {columns.map((column) => {
        const headingId = `${baseId}-${column.statusId}`;
        const done = column.status.category === "done";
        return (
          <section
            key={column.statusId}
            aria-labelledby={headingId}
            className="flex flex-col gap-2"
          >
            <ColumnHeading column={column} id={headingId} />
            {column.tasks.length === 0 ? (
              <p className="text-xs text-fg-muted">{t("tasks.emptyStatus")}</p>
            ) : (
              <ul className="divide-y divide-border rounded-card border border-border bg-surface">
                {column.tasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex min-h-(--size-row) flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2"
                  >
                    <span className="min-w-0 grow basis-60 truncate text-sm text-fg">
                      {task.title}
                    </span>
                    <TaskMeta task={task} today={today} done={done} />
                  </li>
                ))}
              </ul>
            )}
            <MoreNote column={column} />
          </section>
        );
      })}
    </div>
  );
}
