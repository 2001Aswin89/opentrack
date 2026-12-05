"use client";

import { CaretDownIcon, MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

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
import { useCommand } from "@/lib/commands/commands";
import { cn } from "@/lib/cn";
import { hasFilters, NO_FILTERS, type ListState } from "@/lib/nav/list-state";
import { t, type MessageKey } from "@/lib/i18n";
import {
  DUE_FILTERS,
  PRIORITIES,
  TASK_SEARCH_MAX_LENGTH,
  type DueFilter,
} from "@/shared/schemas/task";

import { PriorityIcon, priorityName } from "../priority";
import { useLabels } from "../queries";
import { StatusIcon } from "../status-icon";

/** Search waits for a short pause in typing, so the URL is not rewritten on every key. */
export const SEARCH_DEBOUNCE_MS = 300;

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
};

/** Search and the basic filters (LLD-frontend 4.3, 5.1); every choice lives in the URL. */
export function FilterBar({ project, state, onStateChange }: FilterBarProps) {
  const labels = useLabels();
  const set = (patch: Partial<ListState>) => onStateChange({ ...state, ...patch });
  const toggle = <T,>(values: T[], value: T) =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

  return (
    <div
      role="search"
      aria-label={t("filters.label")}
      className="flex flex-wrap items-center gap-2"
    >
      <SearchField value={state.q} onChange={(q) => set({ q })} />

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

      {hasFilters(state) ? (
        <Button variant="ghost" size="compact" onClick={() => set(NO_FILTERS)}>
          <XIcon aria-hidden className="size-4" />
          {t("filters.clear")}
        </Button>
      ) : null}
    </div>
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
          "hover:bg-surface-muted data-[state=open]:bg-surface-muted",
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

/**
 * Typing updates the URL after a short pause, or at once when focus leaves the field (so clicking
 * a view tab or a task straight after typing uses the new text). A change from outside (Clear
 * filters, Back) resets the field, but never overwrites text typed after the last update was sent.
 */
function SearchField({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const [sent, setSent] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(value);
  const inputId = useId();

  if (value !== seen) {
    setSeen(value);
    if (value !== sent) setText(value);
  }

  useCommand("focus-search", () => input.current?.focus());
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function send(next: string) {
    timer.current = null;
    setSent(next);
    onChange(next);
  }

  function commit(next: string, delay: number) {
    if (timer.current) clearTimeout(timer.current);
    pending.current = next;
    timer.current = setTimeout(() => send(next), delay);
  }

  function flush() {
    if (!timer.current) return;
    clearTimeout(timer.current);
    send(pending.current);
  }

  return (
    <div className="relative min-w-0 grow basis-48 sm:max-w-72">
      <label htmlFor={inputId} className="sr-only">
        {t("filters.search")}
      </label>
      <MagnifyingGlassIcon
        aria-hidden
        className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
      />
      <input
        ref={input}
        id={inputId}
        type="search"
        value={text}
        maxLength={TASK_SEARCH_MAX_LENGTH}
        placeholder={t("filters.searchPlaceholder")}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setText(event.target.value);
          commit(event.target.value, SEARCH_DEBOUNCE_MS);
        }}
        onBlur={flush}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setText("");
            commit("", 0);
            event.currentTarget.blur();
          }
        }}
        className="h-(--size-control-compact) w-full rounded-control border border-border-strong bg-surface ps-8 pe-2.5 text-sm text-fg placeholder:text-fg-muted"
      />
    </div>
  );
}
