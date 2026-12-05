"use client";

import { XIcon } from "@phosphor-icons/react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

import { Button } from "./button";

/** Dialogs are only for short forms and confirmations (DESIGN.md 9). */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/** Form dialogs open in their first field, not on the close button that comes before it. */
const FIRST_FIELD =
  "input:not([type='hidden']):not(:disabled), textarea:not(:disabled), select:not(:disabled)";

function focusFirstField(event: Event) {
  const field = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
    FIRST_FIELD,
  );
  if (!field) return;
  event.preventDefault();
  field.focus();
}

type DialogContentProps = {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** Where focus goes on close, when not back to the element that opened the dialog. */
  onCloseAutoFocus?: (event: Event) => void;
};

export function DialogContent({
  title,
  description,
  children,
  footer,
  className,
  onCloseAutoFocus,
}: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-(--layer-dialog) bg-overlay data-[state=closed]:pointer-events-none! data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content
        onOpenAutoFocus={focusFirstField}
        onCloseAutoFocus={onCloseAutoFocus}
        className={cn(
          // Near the top and growing downwards, so an error appearing never moves the dialog (S20-03).
          "fixed top-[10dvh] left-1/2 z-(--layer-dialog) flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col gap-4 overflow-y-auto overscroll-contain",
          "rounded-dialog border border-border bg-surface-raised p-6 text-fg shadow-3",
          "data-[state=closed]:pointer-events-none! data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <DialogPrimitive.Title className="text-lg font-semibold">{title}</DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="text-sm text-fg-secondary">
                {description}
              </DialogPrimitive.Description>
            ) : null}
          </div>
          <DialogPrimitive.Close asChild>
            <Button variant="ghost" size="icon" aria-label={t("common.close")}>
              <XIcon aria-hidden className="size-4" />
            </Button>
          </DialogPrimitive.Close>
        </div>
        {children}
        {footer ? <div className="flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
