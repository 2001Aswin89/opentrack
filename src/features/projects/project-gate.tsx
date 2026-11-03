"use client";

import { ArchiveIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import { errorMessageKey } from "@/client/errors";
import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRegion } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import { NavLink } from "@/lib/nav/context";
import { useDocumentTitle } from "@/lib/use-document-title";
import { isAppError } from "@/shared/errors";

import { useProject, useSetProjectArchived } from "./queries";

/** Loads a project by key and shows loading and not-found states, for every project page. */
export function ProjectGate({
  projectKey,
  fallback,
  children,
}: {
  projectKey: string;
  /** Shimmer placeholder shaped like the page. */
  fallback: ReactNode;
  children: (project: ProjectWithStatuses) => ReactNode;
}) {
  const project = useProject(projectKey);
  const missing = project.isError && isAppError(project.error, "not_found");
  // The loaded screens name the tab themselves; these states name it here (S44-04).
  useDocumentTitle(
    project.isError ? [t(missing ? "project.notFoundHeading" : "project.loadFailedHeading")] : [],
  );
  if (project.isPending) {
    return <LoadingRegion label={t("project.loading")}>{fallback}</LoadingRegion>;
  }
  if (project.isError) {
    return (
      <div className="flex flex-col gap-2 px-4 py-6 sm:px-6 lg:px-8">
        {missing ? (
          <>
            <h1 className="text-xl font-semibold text-fg">{t("project.notFoundHeading")}</h1>
            <p className="text-sm text-fg-secondary">
              {t("project.notFoundBody", { key: projectKey })}
            </p>
            {/* The way back, as on the page-not-found screen (S44-05). */}
            <NavLink
              to={{ name: "home" }}
              className="self-start text-sm text-accent underline-offset-4 hover:underline"
            >
              {t("notFound.home")}
            </NavLink>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-fg">{t("project.loadFailedHeading")}</h1>
            <LoadError error={project.error} onRetry={() => project.refetch()} />
          </>
        )}
      </div>
    );
  }
  return <>{children(project.data)}</>;
}

/** Archived projects are read-only; this says so and offers the way back. */
export function ArchivedNotice({ project }: { project: ProjectWithStatuses }) {
  const setArchived = useSetProjectArchived();
  const { toast } = useToast();
  if (project.archivedAt === null) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface-muted px-4 py-3 text-sm text-fg-secondary"
    >
      <ArchiveIcon aria-hidden className="size-4 shrink-0" />
      <p className="min-w-0 flex-1">{t("project.archivedNotice")}</p>
      <Button
        variant="secondary"
        size="compact"
        pending={setArchived.isPending}
        onClick={() =>
          setArchived.mutate(
            { id: project.id, archived: false },
            {
              onSuccess: () => toast({ title: t("project.restored", { name: project.name }) }),
              onError: (error) => toast({ title: t(errorMessageKey(error)), tone: "danger" }),
            },
          )
        }
      >
        {t("project.restore")}
      </Button>
    </div>
  );
}
