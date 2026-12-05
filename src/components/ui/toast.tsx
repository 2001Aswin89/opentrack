"use client";

import { WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import { Toast as ToastPrimitive } from "radix-ui";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** How long a notification stays before closing by itself. Hovering or focusing pauses it. */
const TOAST_DURATION_MS = 5000;

export type ToastOptions = {
  title: string;
  description?: string;
  /** "danger" for failures: announced immediately and shown with an error icon. */
  tone?: "default" | "danger";
  action?: { label: string; onClick: () => void | Promise<void> };
};

type ToastItem = ToastOptions & { id: number; open: boolean };

type ToastContextValue = { toast: (options: ToastOptions) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Notifications for transient results (DESIGN.md 9): bottom-end on desktop, above the safe area on
 * phones, announced by screen readers, never with exclamation marks.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((options: ToastOptions) => {
    setItems((current) => [...current, { ...options, id: Date.now() + Math.random(), open: true }]);
  }, []);

  const close = (id: number) =>
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, open: false } : item)),
    );

  const remove = (id: number) => setItems((current) => current.filter((item) => item.id !== id));

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      <ToastPrimitive.Provider duration={TOAST_DURATION_MS} label={t("toast.region")}>
        {children}
        {items.map((item) => (
          <ToastPrimitive.Root
            key={item.id}
            open={item.open}
            type={item.tone === "danger" ? "foreground" : "background"}
            onOpenChange={(open) => (open ? undefined : close(item.id))}
            onAnimationEnd={() => (item.open ? undefined : remove(item.id))}
            className={cn(
              "flex items-start gap-3 rounded-card border border-border bg-surface-raised p-3 text-fg shadow-2",
              "data-[state=closed]:pointer-events-none! data-[state=closed]:animate-toast-out data-[state=open]:animate-toast-in",
            )}
          >
            {item.tone === "danger" ? (
              <WarningCircleIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
            ) : null}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <ToastPrimitive.Title className="text-sm font-medium">
                {item.title}
              </ToastPrimitive.Title>
              {item.description ? (
                <ToastPrimitive.Description className="text-sm text-fg-secondary">
                  {item.description}
                </ToastPrimitive.Description>
              ) : null}
            </div>
            {item.action ? (
              <ToastPrimitive.Action
                altText={item.action.label}
                onClick={item.action.onClick}
                className="shrink-0 rounded-control px-2 text-sm font-medium text-accent transition-feedback hover:text-accent-strong"
              >
                {item.action.label}
              </ToastPrimitive.Action>
            ) : null}
            <ToastPrimitive.Close
              aria-label={t("common.close")}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-control text-fg-muted transition-feedback hover:bg-surface-muted hover:text-fg"
            >
              <XIcon aria-hidden className="size-3.5" />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed end-0 bottom-0 z-(--layer-toast) flex w-full max-w-sm flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside a ToastProvider");
  return context;
}
