"use client";

import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { useReturnFocus } from "@/components/ui/return-focus";
import { Skeleton } from "@/components/ui/skeleton";
import { useCommand } from "@/lib/commands/commands";
import { t } from "@/lib/i18n";

/**
 * The command palette (LLD-frontend 4.1; TEST-PLAN S10-01 to S10-06): Ctrl+K or Cmd+K, or the top
 * bar's search button. Go to a page, run an action, or open a task. Searching tasks across every
 * project needs the server (M2), so outside a project tasks are opened by key.
 */

/**
 * The palette's contents load the first time it opens, not with the page (S17-03). `loading`
 * also gives it its own Suspense boundary; without one, loading would hide the page behind it.
 */
const PaletteBody = dynamic(() => import("./palette-body").then((m) => m.PaletteBody), {
  loading: () => <Skeleton className="m-3 h-8" />,
});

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
        <DialogPrimitive.Overlay className="fixed inset-0 z-(--layer-dialog) bg-overlay data-[state=closed]:pointer-events-none! data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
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
          className="fixed top-[12dvh] left-1/2 z-(--layer-dialog) flex max-h-[76dvh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-dialog border border-border bg-surface-raised text-fg shadow-3 data-[state=closed]:pointer-events-none! data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in"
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
