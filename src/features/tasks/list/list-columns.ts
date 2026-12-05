"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

import { createStoredValue, type StoredValue } from "@/lib/stored-value";

/**
 * Which list columns show (LLD-frontend 4.3; TEST-PLAN S11-05). The title always does; the others
 * can be hidden, per project, in this browser. On narrow screens some are hidden anyway.
 */

export const LIST_COLUMNS = ["key", "status", "priority", "assignee", "due", "updated"] as const;
export type ListColumn = (typeof LIST_COLUMNS)[number];

const STORAGE_PREFIX = "plotstead.columns.";
const isColumn = (value: string): value is ListColumn =>
  (LIST_COLUMNS as readonly string[]).includes(value);

/** "key,updated" → hidden columns; unknown names are ignored. */
export function parseHiddenColumns(text: string): Set<ListColumn> {
  return new Set(text.split(",").filter(isColumn));
}

/** Hidden columns → "key,updated", in column order. */
export function formatHiddenColumns(hidden: ReadonlySet<ListColumn>): string {
  return LIST_COLUMNS.filter((column) => hidden.has(column)).join(",");
}

const isStoredText = (value: unknown): value is string =>
  typeof value === "string" && value.split(",").every((part) => part === "" || isColumn(part));

const stores = new Map<string, StoredValue<string>>();
function storeFor(projectId: string): StoredValue<string> {
  let store = stores.get(projectId);
  if (!store) {
    store = createStoredValue(`${STORAGE_PREFIX}${projectId}`, isStoredText, "");
    stores.set(projectId, store);
  }
  return store;
}

export function useHiddenColumns(
  projectId: string,
): [ReadonlySet<ListColumn>, (column: ListColumn, show: boolean) => void] {
  const [store] = useState(() => storeFor(projectId));
  const text = useSyncExternalStore(store.subscribe, store.get, store.getServer);
  // The same set while the choice is unchanged, so rows can skip re-rendering.
  const hidden = useMemo(() => parseHiddenColumns(text), [text]);
  const setShown = (column: ListColumn, show: boolean) => {
    const next = new Set(hidden);
    if (show) next.delete(column);
    else next.add(column);
    store.set(formatHiddenColumns(next));
  };
  return [hidden, setShown];
}
