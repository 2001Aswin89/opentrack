"use client";

import { FolderSimpleIcon } from "@phosphor-icons/react";

import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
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
          <p className="text-sm text-fg-muted" aria-live="polite">
            {t("projects.loading")}
          </p>
        ) : projects.isError ? (
          <div role="alert" className="flex items-center gap-3 text-sm text-danger">
            {t(errorMessageKey(projects.error))}
            <Button variant="secondary" size="compact" onClick={() => projects.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : projects.data.data.length === 0 ? (
          <div className="flex flex-col items-start gap-2 rounded-card border border-dashed border-border p-6">
            <FolderSimpleIcon aria-hidden className="size-5 text-fg-muted" />
            <p className="text-lg font-semibold text-fg">{t("projects.emptyHeading")}</p>
            <p className="text-sm text-fg-secondary">{t("projects.emptyBody")}</p>
          </div>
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
