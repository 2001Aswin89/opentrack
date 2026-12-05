"use client";

import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useId, useState } from "react";

import { useMe } from "@/client/session";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { useTaskActivity } from "../queries";

import { activityLines } from "./activity-text";

/** Collapsed by default and loaded when opened (LLD-frontend 4.5). Newest first. */
export function History({ task, today }: { task: Task; today: string }) {
  const [open, setOpen] = useState(false);
  const [now] = useState(() => new Date());
  const me = useMe();
  const activity = useTaskActivity(task.id, open);
  const listId = useId();
  const Caret = open ? CaretDownIcon : CaretRightIcon;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-fg">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
          className="-ms-1.5 inline-flex h-(--size-control-compact) items-center gap-1.5 rounded-control px-1.5 transition-feedback hover:bg-surface-muted"
        >
          <Caret aria-hidden className="size-3.5 text-fg-muted" />
          {t("history.heading")}
        </button>
      </h3>
      {open ? (
        activity.isPending ? (
          <div id={listId} aria-hidden className="flex flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : (
          <ol id={listId} className="flex flex-col gap-2">
            {(activity.data ?? []).map((entry) =>
              activityLines(entry, { meId: me.id, today }).map((line, i) => (
                <li
                  key={`${entry.id}-${i}`}
                  className="flex flex-wrap items-baseline gap-x-2 text-sm"
                >
                  <span className="text-fg-secondary">{line}</span>
                  <time
                    dateTime={entry.createdAt}
                    title={formatDateTime(entry.createdAt)}
                    className="text-xs text-fg-muted"
                  >
                    {formatRelativeTime(entry.createdAt, now)}
                  </time>
                </li>
              )),
            )}
          </ol>
        )
      ) : null}
    </section>
  );
}
