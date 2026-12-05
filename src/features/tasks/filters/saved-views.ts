"use client";

import { useMemo, useSyncExternalStore } from "react";

import { listStateToSearch, parseListState, type ListState } from "@/lib/nav/list-state";
import { createStoredValue, type StoredValue } from "@/lib/stored-value";
import { newId } from "@/shared/ids";
import { SAVED_VIEWS_MAX, SavedViewSchema, type SavedView } from "@/shared/schemas/saved-view";

/**
 * Saved views (TEST-PLAN S59): per project, in this browser, like the list's columns. A view is the
 * address of the filters, sort and grouping; the open task and collapsed groups are left out, as
 * they describe a moment, not a way of looking at the work.
 */

const STORAGE_PREFIX = "plotstead.views.";
const EMPTY = "[]";

/** The query string a state saves as; equal states give equal strings. */
export function viewSearch(state: ListState): string {
  const search = listStateToSearch({ ...state, task: undefined, collapsed: [] });
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search).sort(([a], [b]) => a.localeCompare(b))) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.toString();
}

/** The state a view stands for, keeping what is open now. */
export function applyView(view: SavedView, current: ListState): ListState {
  return { ...parseListState(new URLSearchParams(view.search)), task: current.task };
}

/** Stored text as views: anything unreadable is ignored, and at most SAVED_VIEWS_MAX are kept. */
export function parseViews(text: string): SavedView[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((item) => {
      const parsed = SavedViewSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    })
    .slice(0, SAVED_VIEWS_MAX);
}

/** Views with one saved: a view of the same name (in any case) is replaced, in its place. */
export function withView(views: readonly SavedView[], view: SavedView): SavedView[] {
  const key = view.name.trim().toLocaleLowerCase();
  const at = views.findIndex((existing) => existing.name.toLocaleLowerCase() === key);
  if (at === -1) return [...views, view].slice(0, SAVED_VIEWS_MAX);
  return views.map((existing, index) => (index === at ? { ...view, id: existing.id } : existing));
}

const isStoredText = (value: unknown): value is string => typeof value === "string";

const stores = new Map<string, StoredValue<string>>();
function storeFor(projectId: string): StoredValue<string> {
  let store = stores.get(projectId);
  if (!store) {
    store = createStoredValue(`${STORAGE_PREFIX}${projectId}`, isStoredText, EMPTY);
    stores.set(projectId, store);
  }
  return store;
}

export function useSavedViews(projectId: string) {
  const store = useMemo(() => storeFor(projectId), [projectId]);
  const text = useSyncExternalStore(store.subscribe, store.get, store.getServer);
  const views = useMemo(() => parseViews(text), [text]);
  const write = (next: SavedView[]) => store.set(JSON.stringify(next));
  return {
    views,
    full: views.length >= SAVED_VIEWS_MAX,
    save: (name: string, state: ListState) =>
      write(withView(views, { id: newId(), name: name.trim(), search: viewSearch(state) })),
    remove: (id: string) => write(views.filter((view) => view.id !== id)),
  };
}
