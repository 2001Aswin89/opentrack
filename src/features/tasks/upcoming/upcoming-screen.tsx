"use client";

import { CalendarCheckIcon } from "@phosphor-icons/react";
import { useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useProjects } from "@/features/projects/queries";
import { cn } from "@/lib/cn";
import { formatWeekdayDate } from "@/lib/format";
import { t, type MessageKey } from "@/lib/i18n";
import { NavLink, useNavigation } from "@/lib/nav/context";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useToday } from "@/lib/use-today";
import { paletteVar } from "@/shared/palette";
import type { Project } from "@/shared/schemas/project";
import { UPCOMING_DEFAULT_DAYS, UPCOMING_RANGES, type Task } from "@/shared/schemas/task";

import { useUpcomingTasks } from "../queries";
import { RepeatMark } from "../repeat-mark";
import { useCompleteTask } from "../use-complete-task";

/**
 * Upcoming (TEST-PLAN S50-04, S50-05): what is due across every active project, for people who
 * run several clients' work. Overdue first, then today, then the next 7 days; each task opens in
 * its own project's list, and can be ticked done here (S51-01).
 */

type GroupId = "overdue" | "today" | "week";
const GROUPS: { id: GroupId; heading: MessageKey }[] = [
  { id: "overdue", heading: "upcoming.overdue" },
  { id: "today", heading: "upcoming.today" },
  { id: "week", heading: "upcoming.next" },
];

/** The range in the address (?days=30), or the default for anything else (S55-02). */
function rangeOf(search: URLSearchParams): number {
  const days = Number(search.get("days"));
  return (UPCOMING_RANGES as readonly number[]).includes(days) ? days : UPCOMING_DEFAULT_DAYS;
}

function groupOf(task: Task, today: string): GroupId {
  const due = task.dueDate ?? today;
  return due < today ? "overdue" : due === today ? "today" : "week";
}

export function UpcomingScreen() {
  useDocumentTitle([t("upcoming.title")]);
  const today = useToday();
  const navigation = useNavigation();
  const days = rangeOf(navigation.search);
  const upcoming = useUpcomingTasks(today, days);
  const projects = useProjects();
  const byId = new Map((projects.data?.data ?? []).map((project) => [project.id, project]));

  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-fg">{t("upcoming.title")}</h1>
        <p className="text-sm text-fg-secondary">{t("upcoming.body", { days })}</p>
      </div>

      <div
        role="group"
        aria-label={t("upcoming.range")}
        className="inline-flex w-fit rounded-control border border-border-strong bg-surface p-0.5"
      >
        {UPCOMING_RANGES.map((range) => (
          <button
            key={range}
            type="button"
            aria-pressed={days === range}
            onClick={() =>
              navigation.navigate(
                { name: "upcoming" },
                {
                  search: range === UPCOMING_DEFAULT_DAYS ? {} : { days: String(range) },
                  replace: true,
                },
              )
            }
            className="inline-flex h-(--size-control-compact) items-center rounded-chip px-2.5 text-sm text-fg-secondary transition-feedback hover:text-fg aria-pressed:bg-surface-muted aria-pressed:text-fg"
          >
            {t("upcoming.days", { days: range })}
          </button>
        ))}
      </div>

      {upcoming.isPending ? (
        <LoadingRegion label={t("upcoming.loading")} className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-(--size-row) w-full" />
          ))}
        </LoadingRegion>
      ) : upcoming.isError ? (
        <LoadError error={upcoming.error} onRetry={() => upcoming.refetch()} />
      ) : upcoming.data.length === 0 ? (
        <EmptyState
          icon={<CalendarCheckIcon />}
          heading={t("upcoming.emptyHeading", { days })}
          body={t("upcoming.emptyBody", { days })}
        />
      ) : (
        GROUPS.map(({ id, heading }) => {
          const tasks = upcoming.data.filter((task) => groupOf(task, today) === id);
          if (tasks.length === 0) return null;
          return (
            <section key={id} aria-labelledby={`upcoming-${id}`} className="flex flex-col gap-2">
              <h2
                id={`upcoming-${id}`}
                className={cn(
                  "flex items-baseline gap-2 text-sm font-semibold",
                  id === "overdue" ? "text-danger" : "text-fg",
                )}
              >
                {t(heading, { days })}
                <span className="text-xs font-normal text-fg-muted tabular-nums">
                  {tasks.length}
                </span>
              </h2>
              <ul className="divide-y divide-border rounded-card border border-border bg-surface">
                {tasks.map((task) => (
                  <UpcomingRow
                    key={task.id}
                    task={task}
                    project={byId.get(task.projectId)}
                    today={today}
                  />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}

function UpcomingRow({
  task,
  project,
  today,
}: {
  task: Task;
  project: Project | undefined;
  today: string;
}) {
  const projectKey = task.key.slice(0, task.key.lastIndexOf("-"));
  const complete = useCompleteTask();
  // Ticked shows at once; the row leaves when the list refreshes, or unticks if the save failed.
  const [ticking, setTicking] = useState(false);
  return (
    // On phones the title has the first line to itself and the key, project and date follow
    // below it; from sm up they share one line (S50-05, exploratory review).
    <li className="flex min-h-(--size-row) items-start gap-3 px-3 py-2 sm:items-center">
      <input
        type="checkbox"
        checked={ticking}
        disabled={ticking}
        aria-label={t("upcoming.markDone", { key: task.key, title: task.title })}
        onChange={async () => {
          setTicking(true);
          if (!(await complete(task))) setTicking(false);
        }}
        className="mt-0.5 shrink-0 sm:mt-0"
      />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <NavLink
          to={{ name: "project", key: projectKey, view: "list" }}
          search={{ task: task.key }}
          className="order-first w-full text-sm text-fg hover:underline sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:truncate"
        >
          {task.title}
        </NavLink>
        <span
          className="shrink-0 font-mono text-xs text-fg-muted sm:order-first sm:w-16"
          translate="no"
        >
          {task.key}
        </span>
        <RepeatMark repeat={task.repeat} />
        {project ? (
          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-fg-secondary">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: paletteVar(project.color, "dot") }}
            />
            <span className="truncate">{project.name}</span>
          </span>
        ) : null}
        <span className="shrink-0 text-xs text-fg-secondary tabular-nums sm:w-24 sm:text-right">
          {task.dueDate ? formatWeekdayDate(task.dueDate, today) : null}
        </span>
      </div>
    </li>
  );
}
