"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { shortcutsPreference } from "./shortcuts-preference";

/**
 * App-wide commands that screens offer and the shell triggers (LLD-frontend 4.1): the top bar's
 * New task button and the single-key shortcuts both run a command only while some screen has
 * registered it. Screens stay unaware of keys and buttons; the shell stays unaware of screens.
 */

export const COMMANDS = [
  "new-task",
  "focus-search",
  "change-status",
  "next-task",
  "previous-task",
  "show-shortcuts",
  "new-project",
  "open-palette",
  "go-upcoming",
  "select-task",
] as const;
export type CommandName = (typeof COMMANDS)[number];

/**
 * Single-key shortcuts (LLD-frontend 4.1): the M1 core keys, plus `j`, `k` and `?` from M1.5.
 * Enter, Escape and the arrow keys are handled by each control and work with shortcuts off.
 */
export const KEY_BINDINGS: Readonly<Record<string, CommandName>> = {
  c: "new-task",
  "/": "focus-search",
  // In the task drawer (LLD-frontend 6.2): open the status menu.
  s: "change-status",
  j: "next-task",
  k: "previous-task",
  "?": "show-shortcuts",
  // From anywhere: what is due across every project (S55-03).
  u: "go-upcoming",
  // In the list: select the focused task for bulk changes (S57-02).
  x: "select-task",
};

/** The key bound to a command, for showing it (the shortcuts list). */
export function keyFor(name: CommandName): string {
  const key = Object.keys(KEY_BINDINGS).find((candidate) => KEY_BINDINGS[candidate] === name);
  if (!key) throw new Error(`No key is bound to ${name}`);
  return key;
}

type Handler = () => void;

function createRegistry() {
  const handlers = new Map<CommandName, Handler[]>();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    register(name: CommandName, handler: Handler) {
      handlers.set(name, [...(handlers.get(name) ?? []), handler]);
      notify();
      return () => {
        handlers.set(
          name,
          (handlers.get(name) ?? []).filter((h) => h !== handler),
        );
        notify();
      };
    },
    /** The most recently registered handler wins (the innermost screen). */
    run(name: CommandName): boolean {
      const handler = handlers.get(name)?.at(-1);
      handler?.();
      return handler !== undefined;
    },
    has: (name: CommandName) => (handlers.get(name)?.length ?? 0) > 0,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

type Registry = ReturnType<typeof createRegistry>;

const CommandsContext = createContext<Registry | null>(null);

/**
 * Whether a key press should be ignored as a shortcut: the person is typing, a menu or dialog has
 * the key (menus type-ahead with letters), or a modifier is held (browser and system shortcuts).
 */
export function isTypingContext(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return true;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset"].includes(target.type);
  }
  if (target.closest("[role='menu'], [role='listbox'], [role='alertdialog']")) return true;
  // Dialogs block shortcuts, except the keys a dialog lists in data-shortcut-keys (the drawer).
  const dialog = target.closest("[role='dialog']");
  if (dialog)
    return !(dialog.getAttribute("data-shortcut-keys") ?? "").split(" ").includes(event.key);
  return false;
}

/** For a dialog that accepts some shortcuts: `data-shortcut-keys={SHORTCUT_KEYS_IN_DRAWER}`. */
export const SHORTCUT_KEYS_IN_DRAWER = "s";

export function CommandsProvider({ children }: { children: ReactNode }) {
  const [registry] = useState(createRegistry);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (shortcutsPreference.get() === "off" || isTypingContext(event)) return;
      const command = KEY_BINDINGS[event.key];
      if (command && registry.has(command)) {
        event.preventDefault();
        registry.run(command);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [registry]);

  return <CommandsContext.Provider value={registry}>{children}</CommandsContext.Provider>;
}

function useRegistry(): Registry {
  const registry = useContext(CommandsContext);
  if (!registry) throw new Error("Commands need a CommandsProvider");
  return registry;
}

/** Offers a command while the calling component is mounted (and `enabled`). */
export function useCommand(name: CommandName, handler: Handler, enabled = true) {
  const registry = useRegistry();
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!enabled) return;
    return registry.register(name, () => latest.current());
  }, [registry, name, enabled]);
}

/** Whether some screen offers the command right now, and a way to run it. */
export function useCommandState(name: CommandName): { available: boolean; run: () => void } {
  const registry = useRegistry();
  // The snapshot is the answer itself, so it is never memoised apart from the registry's changes.
  const available = useSyncExternalStore(
    registry.subscribe,
    () => registry.has(name),
    () => false,
  );
  return { available, run: () => registry.run(name) };
}
