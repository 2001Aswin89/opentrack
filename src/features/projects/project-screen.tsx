"use client";

import { GearSixIcon } from "@phosphor-icons/react";

import { Tooltip } from "@/components/ui/tooltip";
import { TaskPreview } from "@/features/tasks/task-preview";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { NavLink } from "@/lib/nav/context";
import { PROJECT_VIEWS, type ProjectView } from "@/lib/nav/routes";
import { t, type MessageKey } from "@/lib/i18n";
import { paletteVar } from "@/shared/palette";

import { ArchivedNotice, ProjectGate } from "./project-gate";
import { ProjectPageSkeleton } from "./project-skeletons";

const VIEW_LABELS: Record<ProjectView, MessageKey> = {
  list: "project.viewList",
  board: "project.viewBoard",
};

const VIEW_PLACEHOLDERS: Record<ProjectView, MessageKey> = {
  list: "project.listComing",
  board: "project.boardComing",
};

export function ProjectScreen({ projectKey, view }: { projectKey: string; view: ProjectView }) {
  return (
    <div className="flex w-full flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
      <ProjectGate projectKey={projectKey} fallback={<ProjectPageSkeleton view={view} />}>
        {(project) => (
          <>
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
              <Tooltip content={t("projectSettings.title")}>
                <NavLink
                  to={{ name: "project-settings", key: project.key }}
                  aria-label={t("projectSettings.title")}
                  className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "ms-auto")}
                >
                  <GearSixIcon aria-hidden className="size-4" />
                </NavLink>
              </Tooltip>
            </header>

            <ArchivedNotice project={project} />

            <nav aria-label={t("project.views")} className="flex gap-1 border-b border-border">
              {PROJECT_VIEWS.map((option) => (
                <NavLink
                  key={option}
                  to={{ name: "project", key: project.key, view: option }}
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
            <TaskPreview project={project} view={view} />
          </>
        )}
      </ProjectGate>
    </div>
  );
}
