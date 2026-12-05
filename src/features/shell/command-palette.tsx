"use client";

import {
  CheckSquareIcon,
  DesktopIcon,
  FolderSimpleIcon,
  GearSixIcon,
  KanbanIcon,
  KeyboardIcon,
  ListBulletsIcon,
  MoonIcon,
  PlusIcon,
  SunIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { useRepositories } from "@/client/provider";
import { qk } from "@/client/query";
import { useReturnFocus } from "@/components/ui/return-focus";
import { useProjects } from "@/features/projects/queries";
import { useCommand, useCommandState } from "@/lib/commands/commands";
import { cn } from "@/lib/cn";
import { t, type MessageKey } from "@/lib/i18n";
import { useNavigation } from "@/lib/nav/context";
import { listStateToSearch, parseListState } from "@/lib/nav/list-state";
import type { Route } from "@/lib/nav/routes";
import { useTheme } from "@/lib/theme/theme-provider";
import { useDebouncedValue } from "@/lib/use-debounced-value";

import { asTaskKey, matchItems, type Matchable } from "./palette-match";

/**
 * The command palette (LLD-frontend 4.1; TEST-PLAN S10-01 to S10-06): Ctrl+K or Cmd+K, or the top
 * bar's search button. Go to a page, run an action, or open a task. Searching tasks across every
 * project needs the server (M2), so outside a project tasks are opened by key.
 */

type Group = "goto" | "actions" | "tasks";
type Item = Matchable & { id: string; group: Group; icon: ReactNode; run: () => void };

const GROUPS: { id: Group; label: MessageKey }[] = [
  { id: "tasks", label: "palette.groupTasks" },
  { id: "goto", label: "palette.groupGoTo" },
  { id: "actions", label: "palette.groupActions" },
];

const TASK_SEARCH_MIN_LENGTH = 2;
const TASK_SEARCH_LIMIT = 8;
const TASK_SEARCH_DELAY_MS = 150;
const ICON = "size-4 shrink-0 text-fg-muted";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  // The chosen item runs once the palette has closed and handed focus back.
  const pending = useRef<(() => void) | null>(null);
  const returnFocus = useReturnFocus();

  useCommand("open-palette", () => setOpen(true));
  useEffect(() => {
    // Not a single-key shortcut, so it works while typing and with shortcuts turned off.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-(--layer-dialog) bg-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={returnFocus.onOpenAutoFocus}
          onCloseAutoFocus={(event) => {
            returnFocus.onCloseAutoFocus(event);
            const action = pending.current;
            pending.current = null;
            // After focus has gone back, so an action that moves focus has the last word.
            if (action) setTimeout(action, 0);
          }}
          className="fixed top-[12dvh] left-1/2 z-(--layer-dialog) flex max-h-[76dvh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-dialog border border-border bg-surface-raised text-fg shadow-3 data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in"
        >
          <VisuallyHidden.Root asChild>
            <DialogPrimitive.Title>{t("palette.title")}</DialogPrimitive.Title>
          </VisuallyHidden.Root>
          <PaletteBody
            onRun={(action) => {
              pending.current = action;
              setOpen(false);
            }}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function PaletteBody({ onRun }: { onRun: (action: () => void) => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const { items, searching } = usePaletteItems(query);
  const listId = useId();
  const optionId = (index: number) => `${listId}-option-${index}`;
  const current = Math.min(active, items.length - 1);

  useEffect(() => {
    if (current >= 0)
      document.getElementById(optionId(current))?.scrollIntoView({ block: "nearest" });
  });

  return (
    <>
      <input
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls={listId}
        aria-activedescendant={current >= 0 ? optionId(current) : undefined}
        aria-autocomplete="list"
        aria-label={t("palette.inputLabel")}
        placeholder={t("palette.placeholder")}
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive(Math.max(0, Math.min(items.length - 1, current + step)));
          } else if (event.key === "Enter") {
            event.preventDefault();
            const item = items[current];
            if (item) onRun(item.run);
          }
        }}
        className="h-12 w-full shrink-0 border-b border-border bg-transparent px-4 text-md text-fg outline-none placeholder:text-fg-muted"
      />
      <div
        id={listId}
        role="listbox"
        aria-label={t("palette.title")}
        className="overflow-y-auto p-2"
      >
        {GROUPS.map((group) => {
          const entries = items
            .map((item, index) => ({ item, index }))
            .filter(({ item }) => item.group === group.id);
          if (entries.length === 0) return null;
          const headingId = `${listId}-${group.id}`;
          return (
            <div key={group.id} role="group" aria-labelledby={headingId} className="py-1">
              <div id={headingId} className="px-2 py-1 text-xs font-medium text-fg-muted">
                {t(group.label)}
              </div>
              {entries.map(({ item, index }) => (
                <div
                  key={item.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === current}
                  onMouseMove={() => setActive(index)}
                  // Keep focus in the field, so the keyboard keeps working after a click.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onRun(item.run)}
                  className={cn(
                    "flex min-h-(--size-control) cursor-default items-center gap-3 rounded-control px-2 text-sm",
                    index === current && "bg-surface-muted",
                  )}
                >
                  {item.icon}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint ? (
                    <span className="shrink-0 font-mono text-xs text-fg-muted" translate="no">
                      {item.hint}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          );
        })}
        {items.length === 0 && !searching ? (
          <p role="status" className="px-2 py-6 text-center text-sm text-fg-muted">
            {t("palette.noResults", { query: query.trim() })}
          </p>
        ) : null}
      </div>
    </>
  );
}

/** Pages, actions and tasks for the text typed so far. */
function usePaletteItems(query: string): { items: Item[]; searching: boolean } {
  const navigation = useNavigation();
  const { route } = navigation;
  const projects = useProjects().data?.data ?? [];
  const newTask = useCommandState("new-task");
  const newProject = useCommandState("new-project");
  const shortcuts = useCommandState("show-shortcuts");
  const { setPreference } = useTheme();
  const { tasks } = useRepositories();

  const go = (to: Route, search?: Parameters<typeof navigation.navigate>[1]) => () =>
    navigation.navigate(to, search);
  const routeKey = route.name === "project" || route.name === "project-settings" ? route.key : "";
  const here = projects.find((project) => project.key === routeKey.toUpperCase());

  const goto: Item[] = [
    {
      id: "all-projects",
      group: "goto",
      label: t("palette.allProjects"),
      icon: <FolderSimpleIcon aria-hidden className={ICON} />,
      run: go({ name: "home" }),
    },
    ...(here
      ? [
          {
            id: "here-board",
            group: "goto" as const,
            label: t("palette.projectBoard", { project: here.name }),
            keywords: here.key,
            icon: <KanbanIcon aria-hidden className={ICON} />,
            run: go({ name: "project", key: here.key, view: "board" }),
          },
          {
            id: "here-list",
            group: "goto" as const,
            label: t("palette.projectList", { project: here.name }),
            keywords: here.key,
            icon: <ListBulletsIcon aria-hidden className={ICON} />,
            run: go({ name: "project", key: here.key, view: "list" }),
          },
          {
            id: "here-settings",
            group: "goto" as const,
            label: t("palette.projectSettings", { project: here.name }),
            keywords: here.key,
            icon: <GearSixIcon aria-hidden className={ICON} />,
            run: go({ name: "project-settings", key: here.key }),
          },
        ]
      : []),
    ...projects.map((project) => ({
      id: `project-${project.id}`,
      group: "goto" as const,
      label: project.name,
      hint: project.key,
      icon: <FolderSimpleIcon aria-hidden className={ICON} />,
      run: go({ name: "project", key: project.key }),
    })),
    {
      id: "settings",
      group: "goto",
      label: t("palette.settings"),
      icon: <GearSixIcon aria-hidden className={ICON} />,
      run: go({ name: "settings" }),
    },
  ];

  const actions: Item[] = [
    ...(newTask.available
      ? [
          {
            id: "new-task",
            group: "actions" as const,
            label: t("palette.newTask"),
            icon: <PlusIcon aria-hidden className={ICON} />,
            run: newTask.run,
          },
        ]
      : []),
    ...(newProject.available
      ? [
          {
            id: "new-project",
            group: "actions" as const,
            label: t("palette.newProject"),
            icon: <PlusIcon aria-hidden className={ICON} />,
            run: newProject.run,
          },
        ]
      : []),
    {
      id: "theme-light",
      group: "actions",
      label: t("palette.themeLight"),
      icon: <SunIcon aria-hidden className={ICON} />,
      run: () => setPreference("light"),
    },
    {
      id: "theme-dark",
      group: "actions",
      label: t("palette.themeDark"),
      icon: <MoonIcon aria-hidden className={ICON} />,
      run: () => setPreference("dark"),
    },
    {
      id: "theme-system",
      group: "actions",
      label: t("palette.themeSystem"),
      icon: <DesktopIcon aria-hidden className={ICON} />,
      run: () => setPreference("system"),
    },
    {
      id: "shortcuts",
      group: "actions",
      label: t("palette.shortcuts"),
      icon: <KeyboardIcon aria-hidden className={ICON} />,
      run: shortcuts.run,
    },
  ];

  // Tasks: a key opens that task from anywhere; inside a project, words search its tasks.
  const key = asTaskKey(query);
  const settled = useDebouncedValue(query.trim(), TASK_SEARCH_DELAY_MS);
  const byKey = useQuery({
    queryKey: qk.task(key ?? ""),
    queryFn: () => tasks.getByKey(key ?? ""),
    enabled: key !== null,
    retry: false,
  });
  const searchFilter = { projectId: here?.id ?? "", q: settled };
  const search = useQuery({
    queryKey: qk.taskSearch({ ...searchFilter, limit: TASK_SEARCH_LIMIT }),
    queryFn: () => tasks.list(searchFilter, { limit: TASK_SEARCH_LIMIT }),
    enabled: here !== undefined && key === null && settled.length >= TASK_SEARCH_MIN_LENGTH,
  });

  const openTask = (taskKey: string) => {
    const projectKey = taskKey.slice(0, taskKey.lastIndexOf("-"));
    const sameProject = projectKey === here?.key;
    const state = parseListState(sameProject ? navigation.search : new URLSearchParams());
    const view = sameProject && route.name === "project" ? route.view : undefined;
    return go(
      { name: "project", key: projectKey, view },
      { search: listStateToSearch({ ...state, task: taskKey }) },
    );
  };
  const found =
    key && byKey.data
      ? [byKey.data]
      : key === null && settled === query.trim()
        ? (search.data?.data ?? [])
        : [];
  const taskItems: Item[] = found.map((task) => ({
    id: `task-${task.id}`,
    group: "tasks",
    label: task.title,
    hint: task.key,
    icon: <CheckSquareIcon aria-hidden className={ICON} />,
    run: openTask(task.key),
  }));

  return {
    items: [...taskItems, ...matchItems([...goto, ...actions], query)],
    searching: (key !== null && byKey.isFetching) || search.isFetching || settled !== query.trim(),
  };
}
