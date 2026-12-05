"use client";

import { CalendarDotsIcon, FolderSimpleIcon, GearSixIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import { LoadError } from "@/components/ui/load-error";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useProjects } from "@/features/projects/queries";
import { useUpcomingTasks } from "@/features/tasks/queries";
import { NavLink, useNavigation } from "@/lib/nav/context";
import type { Route } from "@/lib/nav/routes";
import { useMe } from "@/client/session";
import { t } from "@/lib/i18n";
import { useToday } from "@/lib/use-today";
import { paletteVar } from "@/shared/palette";

const linkClass =
  "flex min-h-(--size-row) min-w-0 items-center gap-2 rounded-control px-2 text-sm text-fg-secondary transition-feedback hover:bg-surface hover:text-fg aria-[current=page]:bg-accent-subtle aria-[current=page]:font-medium aria-[current=page]:text-fg";

function SidebarLink({
  to,
  current,
  onNavigate,
  children,
}: {
  to: Route;
  current: boolean;
  onNavigate?: () => void;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      aria-current={current ? "page" : undefined}
      onClick={onNavigate}
      className={linkClass}
    >
      {children}
    </NavLink>
  );
}

/** How many open tasks are overdue, beside Upcoming (S51-02); nothing when there are none. */
function OverdueCount() {
  const today = useToday();
  const upcoming = useUpcomingTasks(today);
  const overdue = (upcoming.data ?? []).filter((task) => (task.dueDate ?? today) < today).length;
  if (overdue === 0) return null;
  return (
    <span className="ms-auto rounded-chip bg-danger-fill px-1.5 text-xs font-medium text-danger-fill-fg tabular-nums">
      <span aria-hidden>{overdue}</span>
      <span className="sr-only">{t("upcoming.overdueCount", { count: overdue })}</span>
    </span>
  );
}

function projectKeyOf(route: Route | undefined): string | undefined {
  if (route?.name === "project" || route?.name === "project-settings") {
    return route.key.toUpperCase();
  }
  return undefined;
}

/**
 * Workspace, all projects, the project list and settings (DESIGN.md 6.1). The same content is
 * shown inline on desktop and in the slide-in menu on smaller screens; `onNavigate` closes that
 * menu when a link is chosen.
 */
export function Sidebar({ footer, onNavigate }: { footer?: ReactNode; onNavigate?: () => void }) {
  const navigation = useNavigation();
  // Nothing is marked current until the address is known (see Navigation.ready).
  const route = navigation.ready ? navigation.route : undefined;
  const { workspaceName } = useMe();
  const projects = useProjects();
  const activeKey = projectKeyOf(route);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-(--size-topbar) shrink-0 items-center gap-2 border-b border-border px-4">
        <span
          aria-hidden
          className="inline-flex size-6 items-center justify-center rounded-control bg-ink text-xs font-semibold text-ink-fg"
        >
          {workspaceName.charAt(0)}
        </span>
        <span className="min-w-0 truncate text-sm font-semibold text-fg">{workspaceName}</span>
      </div>

      <nav
        aria-label={t("shell.navigation")}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-2"
      >
        <ul>
          <li>
            <SidebarLink
              to={{ name: "home" }}
              current={route?.name === "home"}
              onNavigate={onNavigate}
            >
              <FolderSimpleIcon aria-hidden className="size-4 shrink-0" />
              {t("shell.allProjects")}
            </SidebarLink>
          </li>
          <li>
            <SidebarLink
              to={{ name: "upcoming" }}
              current={route?.name === "upcoming"}
              onNavigate={onNavigate}
            >
              <CalendarDotsIcon aria-hidden className="size-4 shrink-0" />
              {t("upcoming.title")}
              <OverdueCount />
            </SidebarLink>
          </li>
        </ul>

        <section aria-labelledby="sidebar-projects" className="flex flex-col gap-1">
          <h2 id="sidebar-projects" className="px-2 text-xs font-medium text-fg-muted">
            {t("shell.projectsHeading")}
          </h2>
          {projects.isPending ? (
            <LoadingRegion label={t("projects.loadingLabel")} className="flex flex-col">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex min-h-(--size-row) items-center gap-2 px-2">
                  <Skeleton className="size-2 rounded-full" />
                  <Skeleton className="h-3.5 grow" />
                  <Skeleton className="h-3 w-7" />
                </div>
              ))}
            </LoadingRegion>
          ) : projects.isError ? (
            <LoadError
              error={projects.error}
              onRetry={() => projects.refetch()}
              className="px-2 text-xs"
            />
          ) : projects.data.data.length === 0 ? (
            <p className="px-2 text-xs text-fg-muted">{t("shell.noProjects")}</p>
          ) : (
            <ul>
              {projects.data.data.map((project) => (
                <li key={project.id}>
                  <SidebarLink
                    to={{ name: "project", key: project.key }}
                    current={activeKey === project.key}
                    onNavigate={onNavigate}
                  >
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: paletteVar(project.color, "dot") }}
                    />
                    <span className="min-w-0 flex-1 truncate">{project.name}</span>
                    <span className="font-mono text-xs text-fg-muted" translate="no">
                      {project.key}
                    </span>
                  </SidebarLink>
                </li>
              ))}
            </ul>
          )}
        </section>
      </nav>

      <div className="shrink-0 border-t border-border p-2">
        <SidebarLink
          to={{ name: "settings" }}
          current={route?.name === "settings"}
          onNavigate={onNavigate}
        >
          <GearSixIcon aria-hidden className="size-4 shrink-0" />
          {t("shell.settings")}
        </SidebarLink>
        {footer ? <div className="px-2 pt-2 text-xs text-fg-muted">{footer}</div> : null}
      </div>
    </div>
  );
}
