"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { createLocalRepositories } from "@/client/local";
import { DEMO_STORAGE_KEY } from "@/client/local/local-store";
import { RepositoryProvider } from "@/client/provider";
import { createQueryClient } from "@/client/query";
import { NavigationProvider } from "@/lib/nav/context";
import { useHashNavigation } from "@/lib/nav/hash-navigation";
import { t } from "@/lib/i18n";

import { DemoOutlet } from "./demo-outlet";

function browserStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked (private mode, disabled cookies): keep data in memory
  }
}

/**
 * Composition root of the static demo: hash navigation + in-browser data + query cache.
 * The real app (M2) swaps in Next.js navigation and the HTTP repositories; screens don't change.
 */
export function DemoApp() {
  const navigation = useHashNavigation();
  const [{ repositories, store }] = useState(() =>
    createLocalRepositories({ storage: browserStorage(), writes: "batched" }),
  );
  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    const flush = () => store.flush();
    // Another tab changed the demo data: reload it and refresh every query.
    const syncFromOtherTab = (event: StorageEvent) => {
      if (event.key !== DEMO_STORAGE_KEY) return;
      store.reload();
      void queryClient.invalidateQueries();
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("storage", syncFromOtherTab);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("storage", syncFromOtherTab);
    };
  }, [store, queryClient]);

  return (
    <RepositoryProvider value={repositories}>
      <QueryClientProvider client={queryClient}>
        <NavigationProvider value={navigation}>
          <div className="flex min-h-dvh flex-col">
            <p className="border-b border-border bg-surface-muted px-4 py-2 text-xs text-fg-secondary">
              {t("app.demoNotice")}
            </p>
            <main className="flex flex-1 flex-col">
              <DemoOutlet />
            </main>
          </div>
        </NavigationProvider>
      </QueryClientProvider>
    </RepositoryProvider>
  );
}
