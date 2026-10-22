"use client";

import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";

import { useCommand } from "@/lib/commands/commands";
import { t } from "@/lib/i18n";
import { TASK_SEARCH_MAX_LENGTH } from "@/shared/schemas/task";

/** Search waits for a short pause in typing, so the URL is not rewritten on every key. */
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * Typing updates the URL after a short pause, or at once when focus leaves the field (so clicking
 * a view tab or a task straight after typing uses the new text). A change from outside (Clear
 * filters, Back) resets the field, but an update the field sent itself never does: on a slow
 * device several can be on their way before the first comes back (S15-02).
 */
export function SearchField({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  /** Values sent and not yet seen coming back, oldest first. */
  const [echoes, setEchoes] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(value);
  const inputId = useId();

  if (value !== seen) {
    setSeen(value);
    const echo = echoes.indexOf(value);
    if (echo >= 0) {
      setEchoes(echoes.slice(echo + 1));
    } else {
      setEchoes([]);
      setText(value);
    }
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
    setEchoes((list) => [...list, next]);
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
