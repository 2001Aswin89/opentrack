"use client";

import { FolderSimpleIcon } from "@phosphor-icons/react";

import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { NavLink, useNavigation } from "@/lib/nav/context";
import { t } from "@/lib/i18n";
import { paletteVar } from "@/shared/palette";

import { CreateProjectForm } from "./create-project-form";
import { useProjects } from "./queries";

export function ProjectsIndexScreen() {
  const navigation = useNavigation();
  const projects = useProjects();

  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-6 px-4 py-8 sm:px-6">
      <h1 className="text-xl font-semibold text-fg">{t("projects.title")}</h1>

      <CreateProjectForm
        onCreated={(project) =>
          navigation.navigate({ name: "project", key: project.key, view: "board" })
        }
      />

      <section aria-labelledby="all-projects-heading" className="flex flex-col gap-2">
        <h2 id="all-projects-heading" className="text-sm font-medium text-fg-muted">
          {t("projects.listLabel")}
        </h2>

        {projects.isPending ? (
          <LoadingRegion label={t("projects.loadingLabel")} className="flex flex-col gap-2">
            <Skeleton className="h-(--size-row) w-full" />
            <Skeleton className="h-(--size-row) w-full" />
            <Skeleton className="h-(--size-row) w-full" />
          </LoadingRegion>
        ) : projects.isError ? (
          <div role="alert" className="flex items-center gap-3 text-sm text-danger">
            {t(errorMessageKey(projects.error))}
            <Button variant="secondary" size="compact" onClick={() => projects.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : projects.data.data.length === 0 ? (
          <EmptyState
            icon={<FolderSimpleIcon />}
            heading={t("projects.emptyHeading")}
            body={t("projects.emptyBody")}
          />
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {projects.data.data.map((project) => (
              <li key={project.id}>
                <NavLink
                  to={{ name: "project", key: project.key, view: "board" }}
                  className="flex min-h-(--size-row) min-w-0 items-center gap-3 px-4 py-2 hover:bg-surface-muted"
                >
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: paletteVar(project.color, "dot") }}
                  />
                  <span className="min-w-0 truncate text-fg">{project.name}</span>
                  <span className="ms-auto font-mono text-xs text-fg-muted" translate="no">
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
