"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";

import { errorMessageKey } from "@/client/errors";
import { useMe } from "@/client/session";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatCalendarDate } from "@/lib/format";
import { useNavigation } from "@/lib/nav/context";
import { listStateToSearch, parseListState } from "@/lib/nav/list-state";
import { t } from "@/lib/i18n";
import { useToday } from "@/lib/use-today";
import { parseQuickAdd, type QuickAddResult } from "@/shared/domain/quick-add";
import type { Label } from "@/shared/schemas/label";
import { TASK_TITLE_MAX_LENGTH, type Priority } from "@/shared/schemas/task";

import { priorityName } from "../priority";
import { useCreateTask, useLabels } from "../queries";
import { repeatName } from "../repeat";

/**
 * Quick add (LLD-frontend 4.6): Enter creates the task and keeps the field ready for the next
 * one; Escape cancels. Shortcuts in the text (`!high`, `^tomorrow`, `#design`, `@me`) set other
 * fields, and a line under the field says what they will do (S12-05). A second Enter while a
 * create is still running is ignored, so no duplicates are made. The field takes focus only when
 * someone asked for it (`focusRequest`).
 */
export function QuickAdd({
  projectId,
  statusId,
  priority,
  label,
  focusRequest,
  onCancel,
  variant = "row",
  draft,
}: {
  projectId: string;
  /** Omitted: the project's first status. */
  statusId?: string;
  /** The group's priority, when the list is grouped by priority. */
  priority?: Priority;
  /** Names the field for screen readers, e.g. "Add a task to To do". */
  label: string;
  /** Changes each time focus is asked for (the + button, `c` or New task); 0 means never. */
  focusRequest?: number;
  onCancel?: () => void;
  variant?: "row" | "bar";
  /**
   * The text, kept by the caller, so it outlives this field: the empty list's quick add is
   * replaced by the list's own when the first task arrives (S60-01). Omitted: kept here.
   */
  draft?: [string, Dispatch<SetStateAction<string>>];
}) {
  const create = useCreateTask();
  const { toast } = useToast();
  const me = useMe();
  const today = useToday();
  const labels = useLabels().data ?? [];
  const own = useState("");
  const [title, setTitle] = draft ?? own;
  const [titleNeeded, setTitleNeeded] = useState(false);
  const parsed = parseQuickAdd(title, { today, labels });
  const preview = describe(parsed, labels, today);
  const [announcement, setAnnouncement] = useState("");
  const busy = useRef(false);
  // Shift+Enter: create, then open the new task (S20-04).
  const openAfter = useRef(false);
  const navigation = useNavigation();
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const noteId = useId();

  // Before paint, so keys typed as this field replaces another land here; the caret goes after
  // any text carried over.
  useLayoutEffect(() => {
    const field = input.current;
    if (!focusRequest || !field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, [focusRequest]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || busy.current) return;
    if (!parsed.title) {
      setTitleNeeded(true);
      return;
    }
    busy.current = true;
    const submitted = title;
    try {
      const task = await create.mutateAsync({
        projectId,
        statusId,
        title: parsed.title,
        priority: parsed.priority ?? priority,
        dueDate: parsed.dueDate,
        labelIds: parsed.labelIds,
        assigneeId: parsed.assignToMe ? me.id : undefined,
        repeat: parsed.repeat,
      });
      // Only what was saved is cleared: the next title may already be typed (S60-01).
      setTitle((current) => (current === submitted ? "" : current));
      setAnnouncement(t("quickAdd.added", { key: task.key }));
      if (openAfter.current) {
        const state = parseListState(navigation.search);
        navigation.navigate(navigation.route, {
          search: listStateToSearch({ ...state, task: task.key }),
        });
      }
    } catch (error) {
      toast({ title: t(errorMessageKey(error)), tone: "danger" });
    } finally {
      busy.current = false;
      openAfter.current = false;
    }
  }

  return (
    <form
      onSubmit={submit}
      className={cn(
        variant === "bar" &&
          "fixed inset-x-0 bottom-0 z-(--layer-sticky) border-t border-border bg-surface px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden",
      )}
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <input
        ref={input}
        id={inputId}
        // Shortcuts come out of the text, so the title is never longer than this (S44-06).
        maxLength={TASK_TITLE_MAX_LENGTH}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          setTitleNeeded(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") openAfter.current = event.shiftKey;
          if (event.key === "Escape") {
            event.preventDefault();
            setTitle("");
            onCancel?.();
          }
        }}
        placeholder={t("quickAdd.placeholder")}
        autoComplete="off"
        enterKeyHint="done"
        aria-invalid={titleNeeded || undefined}
        aria-describedby={titleNeeded || preview ? noteId : undefined}
        className="h-(--size-control) w-full rounded-control border border-border-strong bg-surface px-2.5 text-sm text-fg placeholder:text-fg-muted aria-invalid:border-danger"
      />
      {titleNeeded ? (
        <p id={noteId} className="mt-1 text-xs text-danger">
          {t("quickAdd.titleNeeded")}
        </p>
      ) : preview ? (
        <p id={noteId} className="mt-1 text-xs text-fg-secondary">
          {preview}
        </p>
      ) : null}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </form>
  );
}

/** What the shortcuts in the text will do, in words; empty when there are none. */
function describe(parsed: QuickAddResult, labels: readonly Label[], today: string): string {
  const parts: string[] = [];
  if (parsed.priority !== undefined) {
    parts.push(t("quickAdd.previewPriority", { priority: t(priorityName(parsed.priority)) }));
  }
  if (parsed.dueDate) {
    parts.push(t("quickAdd.previewDue", { date: formatCalendarDate(parsed.dueDate, today) }));
  }
  const names = labels.filter((label) => parsed.labelIds.includes(label.id)).map((l) => l.name);
  if (names.length > 0) parts.push(t("quickAdd.previewLabels", { labels: names.join(", ") }));
  if (parsed.assignToMe) parts.push(t("quickAdd.previewMe"));
  if (parsed.repeat) {
    parts.push(
      t("quickAdd.previewRepeat", { repeat: t(repeatName(parsed.repeat)).toLocaleLowerCase() }),
    );
  }
  return parts.join(" · ");
}
