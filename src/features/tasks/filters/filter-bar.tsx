"use client";

import { CaretDownIcon, FunnelSimpleIcon, XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { CategoryChip } from "@/components/ui/category-chip";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { hasFilters, NO_FILTERS, type ListState } from "@/lib/nav/list-state";
import { t, tp, type MessageKey } from "@/lib/i18n";
import { DUE_FILTERS, PRIORITIES, type DueFilter } from "@/shared/schemas/task";

import { PriorityIcon, priorityName } from "../priority";
import { useLabels } from "../queries";
import { StatusIcon } from "../status-icon";

import { SearchField } from "./search-field";

const DUE_NAMES: Record<DueFilter, MessageKey> = {
  overdue: "filters.dueOverdue",
  today: "filters.dueToday",
  week: "filters.dueWeek",
  none: "filters.dueNone",
};
const ANY_DUE = "any";

type FilterBarProps = {
  project: ProjectWithStatuses;
  state: ListState;
  onStateChange: (next: ListState) => void;
  /** Shown with the filters in the phone sheet: the list's Group by and Columns. */
  viewOptions?: ReactNode;
};

/** Search and the basic filters (LLD-frontend 4.3, 5.1); every choice lives in the URL. */
export function FilterBar({ project, state, onStateChange, viewOptions }: FilterBarProps) {
  const labels = useLabels();
  const set = (patch: Partial<ListState>) => onStateChange({ ...state, ...patch });
  const toggle = <T,>(values: T[], value: T) =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

  const menus = (
    <>
      <FilterMenu name={t("task.status")} count={state.status.length}>
        {project.statuses.map((status) => (
          <DropdownMenuCheckboxItem
            key={status.id}
            checked={state.status.includes(status.id)}
            onCheckedChange={() => set({ status: toggle(state.status, status.id) })}
          >
            <StatusIcon category={status.category} />
            {status.name}
          </DropdownMenuCheckboxItem>
        ))}
      </FilterMenu>

      <FilterMenu name={t("task.priorityLabel")} count={state.priority.length}>
        {[...PRIORITIES].reverse().map((priority) => (
          <DropdownMenuCheckboxItem
            key={priority}
            checked={state.priority.includes(priority)}
            onCheckedChange={() => set({ priority: toggle(state.priority, priority) })}
          >
            <PriorityIcon priority={priority} />
            {t(priorityName(priority))}
          </DropdownMenuCheckboxItem>
        ))}
      </FilterMenu>

      <FilterMenu name={t("task.labels")} count={state.label.length}>
        {(labels.data ?? []).length === 0 ? (
          <p className="px-2 py-1.5 text-sm text-fg-muted">{t("filters.noLabels")}</p>
        ) : (
          (labels.data ?? []).map((label) => (
            <DropdownMenuCheckboxItem
              key={label.id}
              checked={state.label.includes(label.id)}
              onCheckedChange={() => set({ label: toggle(state.label, label.id) })}
            >
              <CategoryChip color={label.color}>{label.name}</CategoryChip>
            </DropdownMenuCheckboxItem>
          ))
        )}
      </FilterMenu>

      <FilterMenu
        name={t("task.dueDate")}
        count={state.due ? 1 : 0}
        value={state.due ? t(DUE_NAMES[state.due]) : undefined}
      >
        <DropdownMenuRadioGroup
          value={state.due ?? ANY_DUE}
          onValueChange={(value) =>
            set({ due: value === ANY_DUE ? undefined : (value as DueFilter) })
          }
        >
          <DropdownMenuRadioItem value={ANY_DUE}>{t("filters.dueAny")}</DropdownMenuRadioItem>
          {DUE_FILTERS.map((due) => (
            <DropdownMenuRadioItem key={due} value={due}>
              {t(DUE_NAMES[due])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </FilterMenu>
    </>
  );
  const clear = hasFilters(state) ? (
    <Button variant="ghost" size="compact" onClick={() => set(NO_FILTERS)}>
      <XIcon aria-hidden className="size-4" />
      {t("filters.clear")}
    </Button>
  ) : null;

  return (
    <div
      role="search"
      aria-label={t("filters.label")}
      className="flex flex-wrap items-center gap-2"
    >
      <SearchField value={state.q} onChange={(q) => set({ q })} />
      <div className="contents max-md:hidden">
        {menus}
        {clear}
      </div>
      <PhoneFilters count={activeFilters(state)}>
        <div className="flex flex-col items-stretch gap-2">{menus}</div>
        {viewOptions ? (
          <div className="flex flex-col items-stretch gap-2 border-t border-border pt-4 *:justify-start">
            {viewOptions}
          </div>
        ) : null}
        {clear ? <div>{clear}</div> : null}
      </PhoneFilters>
    </div>
  );
}

/** Filters that narrow the tasks; search is left out, as its field is always in view. */
function activeFilters(state: ListState): number {
  return state.status.length + state.priority.length + state.label.length + (state.due ? 1 : 0);
}

/**
 * On phones the filters (and the list's view options) live in a sheet behind one button, so the
 * tasks start right under the search field (S17-01; docs/reviews/2026-10-22-design-audit.md).
 */
function PhoneFilters({ count, children }: { count: number; children: ReactNode }) {
  const name = t("filters.open");
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="secondary"
          size="compact"
          aria-label={count > 0 ? `${name}, ${tp("filters.activeCount", count)}` : name}
          className={cn(
            "md:hidden",
            count > 0 && "border-accent bg-accent-subtle text-accent-strong",
          )}
        >
          <FunnelSimpleIcon aria-hidden className="size-4" />
          {name}
          {count > 0 ? (
            <span aria-hidden className="tabular-nums">
              · {count}
            </span>
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent title={name}>
        <div className="flex flex-col gap-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

function FilterMenu({
  name,
  count,
  value,
  children,
}: {
  name: string;
  count: number;
  /** Shown instead of a count for single-choice filters. */
  value?: string;
  children: ReactNode;
}) {
  const summary = value ?? (count > 0 ? t("filters.selected", { count }) : undefined);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={summary ? `${name}: ${summary}` : name}
        className={cn(
          "inline-flex h-(--size-control-compact) items-center gap-1.5 rounded-control border px-2.5 text-sm",
          "transition-feedback hover:bg-surface-muted data-[state=open]:bg-surface-muted",
          summary
            ? "border-accent bg-accent-subtle text-accent-strong"
            : "border-border-strong bg-surface text-fg-secondary",
        )}
      >
        {name}
        {summary ? <span aria-hidden>· {summary}</span> : null}
        <CaretDownIcon aria-hidden className="size-3 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
