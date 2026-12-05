"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { useRepositories } from "@/client/provider";
import { TASK_QUERY_ROOTS } from "@/client/query";
import { isAppError } from "@/shared/errors";
import type { Task } from "@/shared/schemas/task";

import { createTextSaveQueue, type TextFields } from "../text-save-queue";

/** Description edits save after this pause in typing, and on blur or close (LLD-frontend 4.5). */
export const DESCRIPTION_DEBOUNCE_MS = 800;

function withoutTitle(fields: TextFields): TextFields {
  const next = { ...fields };
  delete next.title;
  return next;
}

export type SaveState = "idle" | "saving" | "saved" | "error" | "conflict";

/**
 * Autosave for a task's title and description. Edits stay on screen while they save; saves run
 * in order through the text-save queue; a conflict keeps the edit and offers Reload or Keep my
 * change; leaving the page with an unsaved or failed edit asks first.
 */
export function useTextAutosave(task: Task) {
  const { tasks } = useRepositories();
  const queryClient = useQueryClient();
  const [queue] = useState(() =>
    createTextSaveQueue({
      initialVersion: task.textVersion,
      save: (fields, textVersion) => tasks.update(task.id, { ...fields, textVersion }),
    }),
  );
  const [edits, setEdits] = useState<TextFields>({});
  const [state, setState] = useState<SaveState>("idle");
  const [failed, setFailed] = useState<TextFields | null>(null);
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDescription = useRef<string | null>(null);
  const inFlight = useRef(0);

  const refresh = () =>
    Promise.all(
      TASK_QUERY_ROOTS.map((root) => queryClient.invalidateQueries({ queryKey: [root] })),
    );

  async function save(fields: TextFields) {
    inFlight.current += 1;
    setState("saving");
    try {
      await queue.enqueue(fields);
      await refresh();
      // Drop an edit only if it is what was saved; newer typing stays on screen.
      setEdits((current) => {
        const next = { ...current };
        if (fields.title !== undefined && next.title === fields.title) delete next.title;
        if (fields.description !== undefined && next.description === fields.description) {
          delete next.description;
        }
        return next;
      });
      setFailed(null);
      if (inFlight.current === 1) setState("saved");
    } catch (error) {
      setFailed((current) => ({ ...current, ...fields }));
      setState(isAppError(error, "version_conflict") ? "conflict" : "error");
    } finally {
      inFlight.current -= 1;
    }
  }

  function cancelTimer() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setTyping(false);
  }

  function changeDescription(value: string) {
    setEdits((current) => ({ ...current, description: value }));
    latestDescription.current = value;
    if (timer.current) clearTimeout(timer.current);
    setTyping(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setTyping(false);
      void save({ description: value });
    }, DESCRIPTION_DEBOUNCE_MS);
  }

  /** On blur and when the drawer closes. */
  function flushDescription() {
    if (!timer.current || latestDescription.current === null) return;
    cancelTimer();
    void save({ description: latestDescription.current });
  }

  function changeTitle(value: string) {
    setEdits((current) => ({ ...current, title: value }));
  }

  /** On Enter or blur. Returns false when the title is empty (nothing is saved). */
  function commitTitle(): boolean {
    const title = (edits.title ?? task.title).trim();
    if (!title) return false;
    if (title === task.title) {
      setEdits((current) => withoutTitle(current));
      return true;
    }
    void save({ title });
    return true;
  }

  /** Conflict: show the newer version and drop the edit. */
  async function reload() {
    cancelTimer();
    setEdits({});
    setFailed(null);
    await refresh();
    queue.setVersion((await tasks.get(task.id)).textVersion);
    setState("idle");
  }

  /** Conflict: save the edit over the newer version, or retry after an error. */
  async function keepMine() {
    if (!failed) return;
    queue.setVersion((await tasks.get(task.id)).textVersion);
    await save(failed);
  }

  const unsaved = typing || state === "saving" || state === "error" || state === "conflict";
  const dirty = Object.keys(edits).length > 0;

  // Follow changes made elsewhere while nothing is being edited here.
  useEffect(() => {
    if (!dirty && inFlight.current === 0) queue.setVersion(task.textVersion);
  }, [dirty, queue, task.textVersion]);

  // Warn before closing or reloading the tab with an unsaved or failed edit.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  // Leaving the drawer saves a description that was still waiting for the pause in typing.
  useEffect(() => {
    const pending = timer;
    const description = latestDescription;
    return () => {
      if (pending.current && description.current !== null) {
        clearTimeout(pending.current);
        void queue
          .enqueue({ description: description.current })
          .then(() => queryClient.invalidateQueries());
      }
    };
  }, [queue, queryClient]);

  return {
    title: edits.title ?? task.title,
    description: edits.description ?? task.description,
    state,
    /** True while an edit is waiting, saving, or failed. */
    unsaved,
    changeTitle,
    commitTitle,
    resetTitle: () => setEdits((current) => withoutTitle(current)),
    changeDescription,
    flushDescription,
    reload,
    keepMine,
  };
}
