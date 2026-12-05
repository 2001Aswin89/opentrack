"use client";

import { ArrowLeftIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/cn";
import { NavLink } from "@/lib/nav/context";
import { PROJECT_VIEWS, type ProjectView } from "@/lib/nav/routes";
import { t, type MessageKey } from "@/lib/i18n";
import { isAppError } from "@/shared/errors";
import { paletteVar } from "@/shared/palette";

import { TaskPreview } from "@/features/tasks/task-preview";

import { useProject } from "./queries";

const VIEW_LABELS: Record<ProjectView, MessageKey> = {
  list: "project.viewList",
  board: "project.viewBoard",
};

const VIEW_PLACEHOLDERS: Record<ProjectView, MessageKey> = {
  list: "project.listComing",
  board: "project.boardComing",
};

export function ProjectScreen({ projectKey, view }: { projectKey: string; view: ProjectView }) {
  const project = useProject(projectKey);

  return (
    <div className="flex w-full flex-col gap-4 px-4 py-6 sm:px-6">
      <NavLink
        to={{ name: "home" }}
        className="inline-flex w-fit items-center gap-1.5 rounded-control text-sm text-fg-secondary hover:text-fg"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        {t("project.back")}
      </NavLink>

      {project.isPending ? (
        <p className="text-sm text-fg-muted" aria-live="polite">
          {t("project.loading")}
        </p>
      ) : project.isError ? (
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-fg">{t("project.notFoundHeading")}</h1>
          <p className="text-sm text-fg-secondary">
            {isAppError(project.error, "not_found")
              ? t("project.notFoundBody", { key: projectKey })
              : t("errors.generic")}
          </p>
        </div>
      ) : (
        <>
          <header className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: paletteVar(project.data.color, "dot") }}
            />
            <h1 className="min-w-0 truncate text-xl font-semibold text-fg">{project.data.name}</h1>
            <span className="font-mono text-sm text-fg-muted" translate="no">
              {project.data.key}
            </span>
          </header>

          <nav aria-label={t("project.views")} className="flex gap-1 border-b border-border">
            {PROJECT_VIEWS.map((option) => (
              <NavLink
                key={option}
                to={{ name: "project", key: project.data.key, view: option }}
                aria-current={option === view ? "page" : undefined}
                className={cn(
                  "-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium text-fg-secondary hover:text-fg",
                  option === view && "border-accent text-fg",
                )}
              >
                {t(VIEW_LABELS[option])}
              </NavLink>
            ))}
          </nav>

          <p className="text-sm text-fg-muted">{t(VIEW_PLACEHOLDERS[view])}</p>
          <TaskPreview project={project.data} view={view} />
        </>
      )}
    </div>
  );
}
