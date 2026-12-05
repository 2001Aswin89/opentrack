"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { errorMessageKey } from "@/client/errors";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Priority } from "@/shared/schemas/task";

import { useCreateTask } from "../queries";

/**
 * Title-only quick add (LLD-frontend 4.6): Enter creates the task and keeps the field ready for
 * the next one; Escape cancels. A second Enter while a create is still running is ignored, so
 * no duplicates are made. The field takes focus only when someone asked for it (`focusRequest`).
 */
export function QuickAdd({
  projectId,
  statusId,
  priority,
  label,
  focusRequest,
  onCancel,
  variant = "row",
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
}) {
  const create = useCreateTask();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();

  useEffect(() => {
    if (focusRequest) input.current?.focus();
  }, [focusRequest]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = title.trim();
    if (!text || busy.current) return;
    busy.current = true;
    try {
      const task = await create.mutateAsync({ projectId, statusId, priority, title: text });
      setTitle("");
      setAnnouncement(t("quickAdd.added", { key: task.key }));
    } catch (error) {
      toast({ title: t(errorMessageKey(error)), tone: "danger" });
    } finally {
      busy.current = false;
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
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setTitle("");
            onCancel?.();
          }
        }}
        placeholder={t("quickAdd.placeholder")}
        autoComplete="off"
        enterKeyHint="done"
        className="h-(--size-control) w-full rounded-control border border-border-strong bg-surface px-2.5 text-sm text-fg placeholder:text-fg-muted"
      />
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </form>
  );
}
