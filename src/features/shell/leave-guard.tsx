"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { t } from "@/lib/i18n";
import { NavigationProvider } from "@/lib/nav/context";
import type { Navigation } from "@/lib/nav/navigation";
import { routeToPath } from "@/lib/nav/routes";

/**
 * Asks before leaving a page with unsaved edits (TEST-PLAN S9-07). In-app navigation goes through
 * the wrapped Navigation, which asks first; closing or reloading the tab gets the browser's own
 * question. The browser's Back button changes the address directly and is not intercepted.
 */

type Guards = { add(isDirty: () => boolean): () => void };

const GuardsContext = createContext<Guards | null>(null);

export function LeaveGuardProvider({
  navigation,
  children,
}: {
  navigation: Navigation;
  children: ReactNode;
}) {
  const [checks] = useState(() => new Set<() => boolean>());
  const [guards] = useState<Guards>(() => ({
    add(isDirty) {
      checks.add(isDirty);
      return () => {
        checks.delete(isDirty);
      };
    },
  }));
  // The navigation waiting for an answer.
  const [pending, setPending] = useState<(() => void) | null>(null);

  const guarded = useMemo<Navigation>(
    () => ({
      ready: navigation.ready,
      route: navigation.route,
      search: navigation.search,
      href: navigation.href,
      navigate(route, options) {
        // Changing filters or sorting stays on the page; only leaving it is guarded.
        const leaving = routeToPath(route) !== routeToPath(navigation.route);
        if (leaving && [...checks].some((isDirty) => isDirty())) {
          setPending(() => () => navigation.navigate(route, options));
          return;
        }
        navigation.navigate(route, options);
      },
    }),
    [navigation, checks],
  );

  return (
    <GuardsContext.Provider value={guards}>
      <NavigationProvider value={guarded}>{children}</NavigationProvider>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title={t("leave.title")}
        description={t("leave.body")}
        confirmLabel={t("leave.confirm")}
        cancelLabel={t("leave.stay")}
        onConfirm={() => {
          setPending(null);
          pending?.();
        }}
      />
    </GuardsContext.Provider>
  );
}

/** Marks the calling page as having unsaved edits while `dirty` is true. */
export function useLeaveGuard(dirty: boolean) {
  const guards = useContext(GuardsContext);
  const latest = useRef(dirty);
  useEffect(() => {
    latest.current = dirty;
  });
  useEffect(() => guards?.add(() => latest.current), [guards]);
  useEffect(() => {
    if (!dirty) return;
    // Closing or reloading the tab: the browser shows its own question.
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
