"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useId, useRef } from "react";

import type { ProjectWithStatuses } from "@/client/repositories";
import type { ListState } from "@/lib/nav/list-state";
import type { ProjectView } from "@/lib/nav/routes";
import { SHORTCUT_KEYS_IN_DRAWER } from "@/lib/commands/commands";
import { t } from "@/lib/i18n";

import { TaskDetails } from "./task-details";

/** From this width the drawer sits beside the list instead of over it (DESIGN.md 6.2). */
export const DRAWER_BESIDE_QUERY = "(min-width: 1280px)";

type DrawerProps = {
  project: ProjectWithStatuses;
  taskKey: string;
  view: ProjectView | undefined;
  state: ListState;
  onClose: () => void;
  /** Beside the list (wide screens) or over it (a modal panel). */
  beside: boolean;
};

/** After closing, focus goes back to the task's row, where the person came from. */
function focusTaskLink(taskKey: string) {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(`[data-task-link="${taskKey}"]`)?.focus();
  });
}

/**
 * The task drawer (LLD-frontend 4.5). Opened by `?task=KEY` in the URL; closing removes it. Over
 * the list it is a modal panel (full screen on phones); beside the list it leaves the list usable.
 */
export function TaskDrawer({ beside, onClose, ...props }: DrawerProps) {
  const headingId = useId();
  const close = () => {
    onClose();
    focusTaskLink(props.taskKey);
  };
  const closeRequestRef = useRef(close);
  const details = (
    <TaskDetails {...props} key={props.taskKey} onClose={close} closeRequestRef={closeRequestRef} />
  );

  if (beside) {
    return (
      <SideDrawer
        headingId={headingId}
        label={t("drawer.label", { key: props.taskKey })}
        closeRequestRef={closeRequestRef}
        details={details}
      />
    );
  }

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => (open ? null : closeRequestRef.current())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-(--layer-drawer) bg-overlay data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          data-shortcut-keys={SHORTCUT_KEYS_IN_DRAWER}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            // A field that undoes its own edit on Escape (the title) keeps the drawer open.
            const active = document.activeElement;
            if (active instanceof HTMLElement && active.dataset.escapeHandled === "true") {
              event.preventDefault();
            }
          }}
          className="fixed inset-y-0 end-0 z-(--layer-drawer) flex w-full flex-col bg-surface text-fg shadow-3 pt-[env(safe-area-inset-top)] pe-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] data-[state=open]:animate-sheet-in md:max-w-(--width-drawer) md:rounded-s-dialog"
        >
          <DialogPrimitive.Title className="sr-only">
            {t("drawer.label", { key: props.taskKey })}
          </DialogPrimitive.Title>
          {details}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function SideDrawer({
  headingId,
  label,
  closeRequestRef,
  details,
}: {
  headingId: string;
  label: string;
  closeRequestRef: React.RefObject<() => void>;
  details: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  // Move focus into the drawer when it opens, so the keyboard continues there.
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-labelledby={headingId}
      onKeyDown={(event) => {
        // Only Escape from inside the drawer itself; menus opened from it are portalled outside
        // and handle their own. A fading tooltip must not swallow it, so defaultPrevented is
        // not checked; fields that undo an edit on Escape stop the event themselves.
        const inside = event.target instanceof Node && ref.current?.contains(event.target);
        if (event.key === "Escape" && inside) {
          event.stopPropagation();
          closeRequestRef.current();
        }
      }}
      className="sticky top-(--size-topbar) h-[calc(100dvh-var(--size-topbar))] w-(--width-drawer) shrink-0 border-s border-border bg-surface outline-none"
    >
      <h2 id={headingId} className="sr-only">
        {label}
      </h2>
      {details}
    </aside>
  );
}
