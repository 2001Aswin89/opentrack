"use client";

import { Fragment, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { keyFor, useCommand, type CommandName } from "@/lib/commands/commands";
import { useShortcutsEnabled } from "@/lib/commands/shortcuts-preference";
import { t, type MessageKey } from "@/lib/i18n";

/**
 * The keyboard shortcuts list (LLD-frontend 4.1; TEST-PLAN S9-01, S9-02). `?` opens it, and so do
 * the account menu and Settings, so it is there for people who turn single-key shortcuts off.
 */

/** One way to press a shortcut: the key bound to a command, or a named key. */
type Keys = { command: CommandName } | { name: MessageKey };
type Shortcut = { keys: Keys[]; label: MessageKey };

const GROUPS: { heading: MessageKey; shortcuts: Shortcut[] }[] = [
  {
    heading: "shortcuts.groupAnywhere",
    shortcuts: [
      { keys: [{ command: "new-task" }], label: "shortcuts.newTask" },
      { keys: [{ command: "focus-search" }], label: "shortcuts.search" },
      { keys: [{ command: "go-upcoming" }], label: "shortcuts.goUpcoming" },
      { keys: [{ command: "show-shortcuts" }], label: "shortcuts.showList" },
    ],
  },
  {
    heading: "shortcuts.groupTasks",
    shortcuts: [
      { keys: [{ name: "keys.down" }, { command: "next-task" }], label: "shortcuts.nextTask" },
      {
        keys: [{ name: "keys.up" }, { command: "previous-task" }],
        label: "shortcuts.previousTask",
      },
      { keys: [{ name: "keys.left" }, { name: "keys.right" }], label: "shortcuts.column" },
      { keys: [{ name: "keys.enter" }], label: "shortcuts.openTask" },
      { keys: [{ command: "select-task" }], label: "shortcuts.selectTask" },
    ],
  },
  {
    heading: "shortcuts.groupQuickAdd",
    shortcuts: [
      { keys: [{ name: "keys.priorityToken" }], label: "shortcuts.tokenPriority" },
      { keys: [{ name: "keys.dueToken" }], label: "shortcuts.tokenDue" },
      { keys: [{ name: "keys.labelToken" }], label: "shortcuts.tokenLabel" },
      { keys: [{ name: "keys.meToken" }], label: "shortcuts.tokenMe" },
      { keys: [{ name: "keys.repeatToken" }], label: "shortcuts.tokenRepeat" },
    ],
  },
  {
    heading: "shortcuts.groupMove",
    shortcuts: [
      { keys: [{ name: "keys.space" }], label: "shortcuts.pickUp" },
      { keys: [{ name: "keys.arrows" }], label: "shortcuts.moveCard" },
      { keys: [{ name: "keys.escape" }], label: "shortcuts.cancelMove" },
    ],
  },
  {
    heading: "shortcuts.groupTask",
    shortcuts: [
      { keys: [{ command: "change-status" }], label: "shortcuts.changeStatus" },
      { keys: [{ name: "keys.escape" }], label: "shortcuts.closeTask" },
    ],
  },
];

function Key({ keys, enabled }: { keys: Keys; enabled: boolean }) {
  const text = "command" in keys ? keyFor(keys.command).toUpperCase() : t(keys.name);
  const off = "command" in keys && !enabled;
  return (
    <kbd
      className={
        off
          ? "rounded-chip border border-border px-1.5 font-mono text-xs text-fg-muted line-through"
          : "rounded-chip border border-border-strong bg-surface px-1.5 font-mono text-xs text-fg"
      }
    >
      {text}
    </kbd>
  );
}

/**
 * Where focus goes on close. Opened from a menu item, which disappears with its menu, focus goes
 * back to the button that opened the menu instead.
 */
function returnTarget(active: Element | null): HTMLElement | null {
  const menu = active?.closest("[role='menu']");
  const trigger = menu?.id ? document.querySelector(`[aria-controls="${menu.id}"]`) : null;
  const target = trigger ?? active;
  return target instanceof HTMLElement ? target : null;
}

export function ShortcutsSheet() {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useShortcutsEnabled();
  const returnTo = useRef<HTMLElement | null>(null);

  useCommand("show-shortcuts", () => {
    returnTo.current = returnTarget(document.activeElement);
    setOpen(true);
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        title={t("shortcuts.title")}
        className="max-w-lg"
        onCloseAutoFocus={(event) => {
          if (!returnTo.current?.isConnected) return;
          event.preventDefault();
          returnTo.current.focus();
        }}
      >
        {enabled ? null : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-surface-muted p-3 text-sm text-fg-secondary">
            <p>{t("shortcuts.offNotice")}</p>
            <Button size="compact" variant="secondary" onClick={() => setEnabled(true)}>
              {t("shortcuts.turnOn")}
            </Button>
          </div>
        )}
        {GROUPS.map((group) => (
          <section key={group.heading} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-fg">{t(group.heading)}</h3>
            <dl className="flex flex-col gap-1.5 text-sm">
              {group.shortcuts.map((shortcut) => (
                <div key={shortcut.label} className="flex items-center justify-between gap-4">
                  <dt className="text-fg-secondary">{t(shortcut.label)}</dt>
                  <dd className="flex shrink-0 items-center gap-1.5">
                    {shortcut.keys.map((keys, index) => (
                      <Fragment key={index}>
                        {index > 0 ? (
                          <span className="text-xs text-fg-muted">{t("shortcuts.or")}</span>
                        ) : null}
                        <Key keys={keys} enabled={enabled} />
                      </Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
