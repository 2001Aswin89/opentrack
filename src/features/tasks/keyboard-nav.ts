"use client";

import type { KeyboardEvent, RefObject } from "react";

import { useCommand } from "@/lib/commands/commands";

/**
 * Moving between tasks with the keyboard (LLD-frontend 4.1; TEST-PLAN S9-04 to S9-06). Down and
 * Up (and `j` and `k` while single-key shortcuts are on) go to the next or previous task; on the
 * board, Left and Right go to the neighbouring column. Tab still reaches every control in a row.
 */

export type TaskMove = "next" | "previous" | "left" | "right";

/**
 * Where focus goes from `current`. `columns` hold the visible tasks in order: one column for the
 * list, one per status on the board. With nothing focused, focus starts at the first task; at an
 * edge there is nowhere to go (null), so focus stays.
 */
export function moveTaskFocus<T>(
  columns: readonly (readonly T[])[],
  current: T | null,
  move: TaskMove,
): T | null {
  const filled = columns.filter((column) => column.length > 0);
  const first = filled[0]?.[0] ?? null;
  const columnIndex = current === null ? -1 : filled.findIndex((c) => c.includes(current));
  const column = filled[columnIndex];
  if (current === null || !column) return first;
  const row = column.indexOf(current);
  if (move === "next") return column[row + 1] ?? null;
  if (move === "previous") return column[row - 1] ?? null;
  // Empty columns were dropped above, so this is the nearest column that has cards.
  const neighbour = filled[columnIndex + (move === "left" ? -1 : 1)];
  return neighbour ? (neighbour[Math.min(row, neighbour.length - 1)] ?? null) : null;
}

/** Every task's link carries data-task-link; on the board, each column's cards sit in an
 * element with data-task-column. */
const TASK_LINK = "[data-task-link]";
const TASK_COLUMN = "[data-task-column]";

const KEY_MOVES: Partial<Record<string, TaskMove>> = {
  ArrowDown: "next",
  ArrowUp: "previous",
  ArrowLeft: "left",
  ArrowRight: "right",
};

/** Task links that are showing (a phone board shows one column; collapsed groups show none). */
function visibleLinks(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(TASK_LINK)].filter(
    (link) => link.getClientRects().length > 0,
  );
}

function columnsIn(container: HTMLElement, layout: "list" | "board"): HTMLElement[][] {
  if (layout === "list") return [visibleLinks(container)];
  return [...container.querySelectorAll<HTMLElement>(TASK_COLUMN)].map(visibleLinks);
}

/** A task's row: the list's ARIA rows, or a table row or list item. */
const TASK_ROW = '[role="row"], tr, li';

/** The task whose link or row control has focus, if any (S57-03). */
export function focusedTask(container: HTMLElement): HTMLElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !container.contains(active)) return null;
  if (active.matches(TASK_LINK)) return active;
  return active.closest(TASK_ROW)?.querySelector<HTMLElement>(TASK_LINK) ?? null;
}

/** The row around a task's link, for its other controls (the selection checkbox, S57-02). */
export function taskRowOf(link: HTMLElement): HTMLElement | null {
  return link.closest<HTMLElement>(TASK_ROW);
}

/**
 * Wires the keys up for a list or board inside `container`; spread the returned handler on the
 * container as `onKeyDown`. `paused` is asked at each key press: while it says yes (a card is
 * picked up), the keys belong to something else.
 */
export function useTaskFocusKeys(
  container: RefObject<HTMLElement | null>,
  { layout, paused = () => false }: { layout: "list" | "board"; paused?: () => boolean },
) {
  function go(from: HTMLElement | null, move: TaskMove) {
    const root = container.current;
    if (!root || paused()) return;
    moveTaskFocus(columnsIn(root, layout), from, move)?.focus();
  }
  const fromFocus = (move: TaskMove) => () => {
    const root = container.current;
    if (root) go(focusedTask(root), move);
  };
  useCommand("next-task", fromFocus("next"));
  useCommand("previous-task", fromFocus("previous"));

  return (event: KeyboardEvent<HTMLElement>) => {
    if (paused() || event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const move = KEY_MOVES[event.key];
    if (!move || (layout === "list" && (move === "left" || move === "right"))) return;
    // Only from a task link: other controls (menu buttons) use the arrows themselves.
    if (!(event.target instanceof HTMLElement) || !event.target.matches(TASK_LINK)) return;
    event.preventDefault();
    go(event.target, move);
  };
}
