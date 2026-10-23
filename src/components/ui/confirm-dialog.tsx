"use client";

import { AlertDialog } from "radix-ui";
import { useRef, useState, type ReactNode } from "react";

import { t } from "@/lib/i18n";

import { Button } from "./button";
import { useReturnFocus } from "./return-focus";

type ConfirmDialogProps = {
  /** The element that opens the dialog, for example a "Delete task…" button. */
  trigger?: ReactNode;
  /** Controlled use, when something other than a trigger opens it (an unsaved-changes guard). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Names the object: "Delete task WEB-12?" */
  title: ReactNode;
  description: ReactNode;
  /** Names the action: "Delete task". */
  confirmLabel: ReactNode;
  /** The safe choice; "Cancel" unless something clearer fits ("Stay"). */
  cancelLabel?: ReactNode;
  tone?: "danger" | "default";
  onConfirm: () => void | Promise<void>;
  /**
   * Where focus goes after confirming, when confirming removes the element that opened the dialog
   * (deleting a row). Otherwise focus goes back to the opener.
   */
  returnFocusTo?: () => HTMLElement | null;
};

/**
 * Confirmation for destructive actions (DESIGN.md 9, LLD-frontend 4.8). Uses an alert dialog:
 * focus starts on Cancel, Escape cancels, and clicking outside does not confirm anything.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel = t("common.cancel"),
  tone = "danger",
  onConfirm,
  returnFocusTo,
  open: controlledOpen,
  onOpenChange,
}: ConfirmDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [pending, setPending] = useState(false);
  const returnFocus = useReturnFocus();
  const confirmed = useRef(false);

  async function confirm() {
    setPending(true);
    try {
      await onConfirm();
      confirmed.current = true;
      setOpen(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      {trigger ? <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger> : null}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-(--layer-dialog) bg-overlay data-[state=closed]:pointer-events-none! data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <AlertDialog.Content
          onOpenAutoFocus={trigger ? undefined : returnFocus.onOpenAutoFocus}
          onCloseAutoFocus={(event) => {
            const target = confirmed.current ? returnFocusTo?.() : null;
            confirmed.current = false;
            if (target) {
              event.preventDefault();
              target.focus();
            } else if (!trigger) {
              returnFocus.onCloseAutoFocus(event);
            }
          }}
          className="fixed top-1/2 left-1/2 z-(--layer-dialog) flex w-[calc(100%-2rem)] max-w-md -translate-1/2 flex-col gap-4 rounded-dialog border border-border bg-surface-raised p-6 text-fg shadow-3 data-[state=closed]:pointer-events-none! data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in"
        >
          <div className="flex flex-col gap-1">
            <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-fg-secondary">
              {description}
            </AlertDialog.Description>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </AlertDialog.Cancel>
            <Button
              variant={tone === "danger" ? "danger" : "primary"}
              pending={pending}
              onClick={confirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
