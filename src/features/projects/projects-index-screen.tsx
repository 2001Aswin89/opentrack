"use client";

import { ArchiveIcon, FolderSimpleIcon, PlusIcon, SquaresFourIcon } from "@phosphor-icons/react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRegion } from "@/components/ui/skeleton";
import { useCan } from "@/client/session";
import { useCommand } from "@/lib/commands/commands";
import { cn } from "@/lib/cn";
import { NavLink, useNavigation } from "@/lib/nav/context";
import { useDocumentTitle } from "@/lib/use-document-title";
import { t } from "@/lib/i18n";
import { paletteVar } from "@/shared/palette";
import type { Project } from "@/shared/schemas/project";

import { NewProjectDialog } from "./new-project-dialog";
import { ProjectRowSkeleton } from "./project-skeletons";
import { useProjectIndex } from "./queries";
import { TemplateDialog } from "./template-dialog";

/** All projects with task counts, active or archived (LLD-frontend 4.2). */
export function ProjectsIndexScreen() {
  useDocumentTitle([t("projects.title")]);
  const navigation = useNavigation();
  const [archived, setArchived] = useState(false);
  const projects = useProjectIndex(archived);
  const open = (project: Project) => navigation.navigate({ name: "project", key: project.key });
  // The command palette's "New project" opens the dialog in the header.
  const [newRequest, setNewRequest] = useState(0);
  // Members work on tasks; owners and admins make projects (S61-09).
  const manages = useCan("project.manage");
  useCommand("new-project", () => setNewRequest((n) => n + 1), manages);

  const newProject = (
    <NewProjectDialog
      openRequest={newRequest}
      onCreated={open}
      trigger={
        <Button>
          <PlusIcon aria-hidden className="size-4" />
          {t("projects.new")}
        </Button>
      }
    />
  );
  const fromTemplate = (
    <TemplateDialog
      onCreated={open}
      trigger={
        <Button variant="secondary">
          <SquaresFourIcon aria-hidden className="size-4" />
          {t("templates.open")}
        </Button>
      }
    />
  );

  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-fg">{t("projects.title")}</h1>
        {manages ? (
          <div className="flex flex-wrap gap-2">
            {fromTemplate}
            {newProject}
          </div>
        ) : null}
      </div>

      <div
        role="group"
        aria-label={t("projects.filterLabel")}
        className="inline-flex w-fit rounded-control border border-border-strong bg-surface p-0.5"
      >
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={archived === value}
            onClick={() => setArchived(value)}
            className={cn(
              "inline-flex h-(--size-control-compact) items-center gap-1.5 rounded-chip px-2.5 text-sm text-fg-secondary transition-feedback hover:text-fg",
              "aria-pressed:bg-surface-muted aria-pressed:text-fg",
            )}
          >
            {value ? <ArchiveIcon aria-hidden className="size-4" /> : null}
            {t(value ? "projects.archived" : "projects.active")}
          </button>
        ))}
      </div>

      <section aria-label={t(archived ? "projects.archived" : "projects.active")}>
        {projects.isPending ? (
          <LoadingRegion
            label={t("projects.loadingLabel")}
            className="divide-y divide-border rounded-card border border-border bg-surface"
          >
            <ProjectRowSkeleton />
            <ProjectRowSkeleton />
            <ProjectRowSkeleton />
          </LoadingRegion>
        ) : projects.isError ? (
          <LoadError error={projects.error} onRetry={() => projects.refetch()} />
        ) : projects.data.data.length === 0 ? (
          archived ? (
            <EmptyState
              icon={<ArchiveIcon />}
              heading={t("projects.archivedEmptyHeading")}
              body={t("projects.archivedEmptyBody")}
            />
          ) : (
            <EmptyState
              size="page"
              icon={<FolderSimpleIcon />}
              heading={t("projects.emptyHeading")}
              body={t(manages ? "projects.emptyBody" : "projects.emptyBodyMember")}
              actions={
                manages ? (
                  <>
                    {newProject}
                    {fromTemplate}
                  </>
                ) : undefined
              }
            />
          )
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {projects.data.data.map((project) => (
              <li key={project.id}>
                <NavLink
                  to={{ name: "project", key: project.key }}
                  className="flex min-h-(--size-row) min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 transition-feedback hover:bg-surface-muted"
                >
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: paletteVar(project.color, "dot") }}
                  />
                  <span className="min-w-0 grow basis-40 truncate text-fg">{project.name}</span>
                  {project.taskCount !== undefined ? (
                    <span className="text-xs text-fg-muted tabular-nums">
                      {t("projects.counts", {
                        open: project.openTaskCount ?? 0,
                        total: project.taskCount,
                      })}
                    </span>
                  ) : null}
                  <span className="font-mono text-xs text-fg-muted" translate="no">
                    {project.key}
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
