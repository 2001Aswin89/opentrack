"use client";

import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { useReturnFocus } from "@/components/ui/return-focus";
import { useCommand } from "@/lib/commands/commands";
import { t } from "@/lib/i18n";
import { useRoute } from "@/lib/nav/context";
import { routeToPath } from "@/lib/nav/routes";

/**
 * The command palette (LLD-frontend 4.1; TEST-PLAN S10-01 to S10-06): Ctrl+K or Cmd+K, or the top
 * bar's search button. Go to a page, run an action, or open a task. Searching tasks across every
 * project needs the server (M2), so outside a project tasks are opened by key.
 */

/**
 * The palette's contents load the first time it opens, not with the page (S17-03). Until they
 * arrive, the field is already there and keeps what is typed (S44-07), so the first letters typed
 * straight after Ctrl+K are not lost on a slow connection or device.
 */
const PaletteBody = lazy(() => import("./palette-body").then((m) => ({ default: m.PaletteBody })));

/** The palette's field while its contents load: the same look, holding the text typed so far. */
function DraftField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      aria-label={t("palette.inputLabel")}
      placeholder={t("palette.placeholder")}
      autoComplete="off"
      spellCheck={false}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-12 w-full shrink-0 border-b border-border bg-transparent px-4 text-md text-fg outline-offset-[calc(var(--focus-width)*-1)] placeholder:text-fg-muted"
    />
  );
}

export function CommandPalette() {
  // The page it was opened on: going to another page by other means, such as the browser's Back
  // button, closes it (S44-08), so it never floats over a page it was not opened for.
  const page = routeToPath(useRoute());
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === page;
  const setOpen = (next: boolean) => setOpenOn(next ? page : null);
  // Text typed before the contents have loaded; they start from it, then it is cleared.
  const [draft, setDraft] = useState("");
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
      setOpenOn((current) => (current === page ? null : page));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [page]);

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
          <Suspense fallback={<DraftField value={draft} onChange={setDraft} />}>
            <PaletteBody
              initialQuery={draft}
              onDraftTaken={() => setDraft("")}
              onRun={(action) => {
                pending.current = action;
                setOpen(false);
              }}
            />
          </Suspense>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
