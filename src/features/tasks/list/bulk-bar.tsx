"use client";

import { CaretDownIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { useState } from "react";

import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/tooltip";
import { formatWeekdayDate } from "@/lib/format";
import { t, tp, type MessageKey } from "@/lib/i18n";
import { useToday } from "@/lib/use-today";
import { addDays } from "@/shared/dates";
import { PRIORITIES, type Task } from "@/shared/schemas/task";

import { PriorityIcon, priorityName } from "../priority";
import { StatusIcon } from "../status-icon";

import { useBulkActions } from "./use-bulk-actions";

const PRIORITIES_HIGH_FIRST = [...PRIORITIES].reverse();

/** Due dates the bar offers, as days from today (S57-01); a date of its own is set per task. */
const DUE_PRESETS: { days: number; name: MessageKey }[] = [
  { days: 0, name: "bulk.dueToday" },
  { days: 1, name: "bulk.dueTomorrow" },
  { days: 7, name: "bulk.dueNextWeek" },
];

/** Where focus goes once the bar has gone: the page's main region, not the top of the page. */
const mainRegion = () => document.getElementById("main-content");

/**
 * The bar shown while tasks are selected in the list (TEST-PLAN S56-01 to S56-05, S57-01): how
 * many, and Status, Priority, Due date and Delete for all of them at once. It stays in view at the bottom of the
 * list, above the phone's add bar. Every action ends the selection.
 */
export function BulkBar({
  project,
  selected,
  onClear,
}: {
  project: ProjectWithStatuses;
  selected: readonly Task[];
  onClear: () => void;
}) {
  const bulk = useBulkActions();
  const today = useToday();
  const [busy, setBusy] = useState(false);
  const count = selected.length;
  const clear = () => {
    onClear();
    mainRegion()?.focus();
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
      clear();
    }
  };

  return (
    <div
      role="region"
      aria-label={t("bulk.region")}
      onKeyDown={(event) => {
        // Escape inside a menu or the dialog closes that first; they are not inside the bar.
        if (event.key !== "Escape" || !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        clear();
      }}
      className="sticky bottom-4 z-(--layer-sticky) flex flex-wrap items-center gap-2 self-center rounded-card border border-border bg-surface-raised px-3 py-2 shadow-2 max-md:bottom-20"
    >
      <span className="text-sm font-medium text-fg tabular-nums" aria-live="polite">
        {t("bulk.selected", { count })}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="compact" disabled={busy}>
            {t("task.status")}
            <CaretDownIcon aria-hidden className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {project.statuses.map((status) => (
            <DropdownMenuItem
              key={status.id}
              onSelect={() => void run(() => bulk.setStatus(selected, status))}
            >
              <StatusIcon category={status.category} />
              {status.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="compact" disabled={busy}>
            {t("task.priorityLabel")}
            <CaretDownIcon aria-hidden className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {PRIORITIES_HIGH_FIRST.map((priority) => (
            <DropdownMenuItem
              key={priority}
              onSelect={() => void run(() => bulk.setPriority(selected, priority))}
            >
              <PriorityIcon priority={priority} />
              {t(priorityName(priority))}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="compact" disabled={busy}>
            {t("task.dueDate")}
            <CaretDownIcon aria-hidden className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {DUE_PRESETS.map(({ days, name }) => (
            <DropdownMenuItem
              key={days}
              onSelect={() =>
                void run(() => {
                  const due = addDays(today, days);
                  return bulk.setDueDate(selected, due, formatWeekdayDate(due, today));
                })
              }
            >
              {t(name)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem onSelect={() => void run(() => bulk.setDueDate(selected, null, ""))}>
            {t("bulk.dueNone")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        trigger={
          <Button variant="secondary" size="compact" disabled={busy}>
            <TrashIcon aria-hidden className="size-4" />
            {t("bulk.delete")}
          </Button>
        }
        title={tp("bulk.deleteTitle", count)}
        description={t("bulk.deleteBody")}
        confirmLabel={tp("bulk.deleteConfirm", count)}
        returnFocusTo={mainRegion}
        onConfirm={() => run(() => bulk.remove(selected))}
      />
      <IconButton label={t("bulk.clear")} icon={<XIcon />} onClick={clear} disabled={busy} />
    </div>
  );
}
