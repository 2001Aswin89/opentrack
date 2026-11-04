"use client";

import { CaretRightIcon } from "@phosphor-icons/react";
import { Fragment, type ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { useProject } from "@/features/projects/queries";
import { NavLink, useNavigation } from "@/lib/nav/context";
import type { Route } from "@/lib/nav/routes";
import { t } from "@/lib/i18n";

type Crumb = { label: ReactNode; to?: Route };

function ProjectName({ projectKey }: { projectKey: string }) {
  const project = useProject(projectKey);
  if (project.isPending) {
    return (
      <span className="inline-flex align-middle">
        <Skeleton className="h-4 w-28" />
        <span className="sr-only">{t("project.loading")}</span>
      </span>
    );
  }
  return <>{project.data?.name ?? projectKey.toUpperCase()}</>;
}

function crumbsFor(route: Route): Crumb[] {
  const projects: Crumb = { label: t("shell.allProjects"), to: { name: "home" } };
  switch (route.name) {
    case "home":
      return [{ label: t("shell.allProjects") }];
    case "project":
      return [projects, { label: <ProjectName projectKey={route.key} /> }];
    case "project-settings":
      return [
        projects,
        {
          label: <ProjectName projectKey={route.key} />,
          to: { name: "project", key: route.key },
        },
        { label: t("projectSettings.title") },
      ];
    case "upcoming":
      return [{ label: t("upcoming.title") }];
    case "settings":
      return [{ label: t("settings.title") }];
    case "kitchen-sink":
      return [{ label: t("kitchenSink.title") }];
    case "not-found":
      return [];
  }
}

/** Where you are; on phones only the current page is shown to save space. */
export function Breadcrumbs() {
  const navigation = useNavigation();
  const crumbs = navigation.ready ? crumbsFor(navigation.route) : [];
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label={t("shell.breadcrumbs")} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <Fragment key={i}>
              <li className={last ? "min-w-0 truncate font-medium text-fg" : "hidden sm:block"}>
                {crumb.to && !last ? (
                  <NavLink
                    to={crumb.to}
                    className="text-fg-secondary transition-feedback hover:text-fg"
                  >
                    {crumb.label}
                  </NavLink>
                ) : (
                  <span aria-current={last ? "page" : undefined}>{crumb.label}</span>
                )}
              </li>
              {last ? null : (
                <li aria-hidden className="hidden text-fg-muted sm:block">
                  <CaretRightIcon className="size-3" />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
