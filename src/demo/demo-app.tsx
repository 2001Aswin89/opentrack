"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";

import { createLocalRepositories } from "@/client/local";
import { DEMO_STORAGE_KEY } from "@/client/local/local-store";
import { DataExportProvider, type DataExport } from "@/client/data-export";
import { DemoControlsProvider, type DemoControls } from "@/client/demo-controls";
import { buildDemoExport } from "@/client/local/demo-export";
import { DEMO_USER_ID } from "@/client/local/local-data";
import { RepositoryProvider } from "@/client/provider";
import { SessionProvider, type Me } from "@/client/session";
import { parseSimulation, withSimulation } from "@/client/simulate";
import { createQueryClient } from "@/client/query";
import { ErrorBoundary } from "@/components/error-boundary";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "@/features/shell/app-shell";
import { LeaveGuardProvider } from "@/features/shell/leave-guard";
import { CommandsProvider } from "@/lib/commands/commands";
import { ToastProvider } from "@/components/ui/toast";
import { useHashNavigation } from "@/lib/nav/hash-navigation";
import { routeToPath } from "@/lib/nav/routes";
import { t } from "@/lib/i18n";
import { localIsoDate } from "@/shared/dates";
import { newId } from "@/shared/ids";

import { DemoOutlet } from "./demo-outlet";

function demoSeed(search: string): "sample" | "large" {
  return new URLSearchParams(search).get("seed") === "large" ? "large" : "sample";
}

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
  // Whether this browser keeps the demo's data: not when storage is blocked, nor after a save
  // fails, as when storage is full (S47-01). The notice then says changes last until closing.
  // The prerendered page and the first render assume saving, so hydration matches; the browser's
  // real answer follows straight after.
  const [storage] = useState(browserStorage);
  const [saveStatus] = useState(() => createSaveStatus(storage !== null));
  const saving = useSyncExternalStore(saveStatus.subscribe, saveStatus.get, () => true);
  const [{ repositories, store, reset }] = useState(() =>
    createLocalRepositories({
      storage,
      onSaveFailed: saveStatus.fail,
      writes: "batched",
      translate: t,
      // Sample projects on a first visit; never while prerendering the page, which has no storage.
      // ?seed=large (before the #) loads a big project in memory only, for checking scale.
      seed: typeof window === "undefined" ? "none" : demoSeed(window.location.search),
    }),
  );
  const [queryClient] = useState(createQueryClient);
  // ?latency=300 and ?failRate=0.1 (before the #) slow down or break data calls, for testing.
  const [simulated] = useState(() =>
    withSimulation(
      repositories,
      parseSimulation(typeof window === "undefined" ? "" : window.location.search),
    ),
  );
  const [me] = useState<Me>(() => ({
    id: DEMO_USER_ID,
    name: t("userMenu.demoUser"),
    workspaceName: t("shell.workspaceName"),
  }));
  const [demoControls] = useState<DemoControls>(() => ({ resetData: async () => reset() }));
  // Settings, Your data: the same export the server writes, so the demo's projects can move to
  // someone's own Plotstead (S45).
  const [dataExport] = useState<DataExport>(() => ({
    kind: "file",
    create: () => {
      const document = buildDemoExport(store.read(), {
        now: new Date().toISOString(),
        appVersion: "demo",
        workspaceId: newId(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      return new Blob([JSON.stringify(document, null, 2)], { type: "application/json" });
    },
    fileName: () => `plotstead-export-${localIsoDate(new Date())}.json`,
  }));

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
    <SessionProvider value={me}>
      <RepositoryProvider value={simulated}>
        <DemoControlsProvider value={demoControls}>
          <DataExportProvider value={dataExport}>
            <QueryClientProvider client={queryClient}>
              <LeaveGuardProvider navigation={navigation}>
                <ToastProvider>
                  <TooltipProvider>
                    <CommandsProvider>
                      <AppShell notice={<DemoNotice saving={saving} />}>
                        <ErrorBoundary
                          resetKey={navigation.ready ? routeToPath(navigation.route) : "loading"}
                          onReset={() => queryClient.resetQueries()}
                        >
                          <DemoOutlet />
                        </ErrorBoundary>
                      </AppShell>
                    </CommandsProvider>
                  </TooltipProvider>
                </ToastProvider>
              </LeaveGuardProvider>
            </QueryClientProvider>
          </DataExportProvider>
        </DemoControlsProvider>
      </RepositoryProvider>
    </SessionProvider>
  );
}

/**
 * The sidebar note in the demo, with the way back to the landing page (S8-10). The demo always
 * lives in the site's demo/ folder, so the landing page is one level up, whatever the base path.
 */
/** Whether the demo's data is being kept, for useSyncExternalStore; it only ever turns false. */
function createSaveStatus(initial: boolean) {
  let saving = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => saving,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    fail: () => {
      if (!saving) return;
      saving = false;
      for (const listener of listeners) listener();
    },
  };
}

function DemoNotice({ saving }: { saving: boolean }) {
  return (
    <p className="flex flex-col items-start gap-1">
      {t(saving ? "app.demoNotice" : "app.demoNoticeNotSaving")}
      <a
        href="../"
        className="text-fg-secondary underline underline-offset-2 transition-feedback hover:text-fg"
      >
        {t("app.aboutLink")}
      </a>
    </p>
  );
}
