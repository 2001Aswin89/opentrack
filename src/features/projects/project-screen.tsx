"use client";

import { GearSixIcon } from "@phosphor-icons/react";
import dynamic from "next/dynamic";

import type { ProjectWithStatuses } from "@/client/repositories";
import { useCan } from "@/client/session";
import { buttonVariants } from "@/components/ui/button";
import { LoadingRegion } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { DRAWER_BESIDE_QUERY, TaskDrawer } from "@/features/tasks/drawer/task-drawer";
import { FilterBar } from "@/features/tasks/filters/filter-bar";
import { ListViewOptions } from "@/features/tasks/list/list-options";
import { TaskList } from "@/features/tasks/list/task-list";
import { useTask } from "@/features/tasks/queries";
import { BoardSkeleton } from "@/features/tasks/task-skeletons";
import { cn } from "@/lib/cn";
import { NavLink, useNavigation } from "@/lib/nav/context";
import { listStateToSearch, parseListState, type ListState } from "@/lib/nav/list-state";
import { PROJECT_VIEWS, type ProjectView } from "@/lib/nav/routes";
import { t, type MessageKey } from "@/lib/i18n";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useMediaQuery } from "@/lib/use-media-query";
import { paletteVar } from "@/shared/palette";

import { ArchivedNotice, ProjectGate } from "./project-gate";
import { ProjectPageSkeleton } from "./project-skeletons";

const VIEW_LABELS: Record<ProjectView, MessageKey> = {
  list: "project.viewList",
  board: "project.viewBoard",
};

const PHONE_QUERY = "(max-width: 767px)";

/** The board and its drag and drop load when the board is first opened (docs/PERFORMANCE.md). */
const TaskBoard = dynamic(
  () => import("@/features/tasks/board/task-board").then((m) => m.TaskBoard),
  {
    loading: () => (
      <LoadingRegion label={t("tasks.loading")}>
        <BoardSkeleton />
      </LoadingRegion>
    ),
  },
);

export function ProjectScreen({
  projectKey,
  view: requested,
}: {
  projectKey: string;
  /** Missing: the board on wider screens, the list on phones (DESIGN.md 6.2). */
  view?: ProjectView;
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  const view = requested ?? (phone ? "list" : "board");
  return (
    <ProjectGate
      projectKey={projectKey}
      fallback={
        <div className="px-4 py-6 sm:px-6 lg:px-8">
          <ProjectPageSkeleton view={view} />
        </div>
      }
    >
      {(project) => <ProjectPage project={project} view={view} requested={requested} />}
    </ProjectGate>
  );
}

/** Header, view tabs and the current view; the task drawer opens over or beside it. */
function ProjectPage({
  project,
  view,
  requested,
}: {
  project: ProjectWithStatuses;
  /** The view shown. */
  view: ProjectView;
  /** The view in the URL, if any; kept as it is when the URL changes. */
  requested: ProjectView | undefined;
}) {
  const navigation = useNavigation();
  const canManage = useCan("project.manage");
  const state = parseListState(navigation.search);
  const beside = useMediaQuery(DRAWER_BESIDE_QUERY);
  const route = { name: "project", key: project.key, view: requested } as const;
  // List settings replace the history entry; opening a task (a link) adds one, so Back closes it.
  const setState = (next: ListState) =>
    navigation.navigate(route, { search: listStateToSearch(next), replace: true });
  const open = useTask(state.task ?? "", state.task !== undefined);
  useDocumentTitle([
    open.data ? `${open.data.key} ${open.data.title}` : state.task,
    project.name,
    t(VIEW_LABELS[view]),
  ]);

  return (
    <div className="flex min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="size-3 shrink-0 rounded-full"
            style={{ backgroundColor: paletteVar(project.color, "dot") }}
          />
          <h1 className="min-w-0 truncate text-xl font-semibold text-fg">{project.name}</h1>
          <span className="font-mono text-sm text-fg-muted" translate="no">
            {project.key}
          </span>
          {/* Project settings are for owners and admins (S61-09). */}
          {canManage ? (
            <Tooltip content={t("projectSettings.title")}>
              <NavLink
                to={{ name: "project-settings", key: project.key }}
                aria-label={t("projectSettings.title")}
                className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "ms-auto")}
              >
                <GearSixIcon aria-hidden className="size-4" />
              </NavLink>
            </Tooltip>
          ) : null}
        </header>

        <ArchivedNotice project={project} />

        <nav aria-label={t("project.views")} className="flex gap-1 border-b border-border">
          {PROJECT_VIEWS.map((option) => (
            <NavLink
              key={option}
              to={{ name: "project", key: project.key, view: option }}
              search={listStateToSearch({ ...state, task: undefined })}
              aria-current={option === view ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium text-fg-secondary transition-feedback hover:text-fg",
                option === view && "border-accent text-fg",
              )}
            >
              {t(VIEW_LABELS[option])}
            </NavLink>
          ))}
        </nav>

        <FilterBar
          project={project}
          state={state}
          onStateChange={setState}
          viewOptions={
            view === "list" ? (
              <ListViewOptions projectId={project.id} state={state} onStateChange={setState} />
            ) : undefined
          }
        />
        {view === "list" ? (
          <TaskList project={project} state={state} onStateChange={setState} />
        ) : (
          <TaskBoard project={project} view={requested} state={state} />
        )}
      </div>

      {state.task ? (
        <TaskDrawer
          project={project}
          taskKey={state.task}
          view={requested}
          state={state}
          beside={beside}
          onClose={() => setState({ ...state, task: undefined })}
        />
      ) : null}
    </div>
  );
}
