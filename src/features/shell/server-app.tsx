"use client";

import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { DataExportProvider } from "@/client/data-export";
import { createHttpRepositories } from "@/client/http/http-repositories";
import { RepositoryProvider } from "@/client/provider";
import { createQueryClient } from "@/client/query";
import { SessionProvider, type Me } from "@/client/session";
import { ErrorBoundary } from "@/components/error-boundary";
import { LoadError } from "@/components/ui/load-error";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DemoOutlet } from "@/demo/demo-outlet";
import { CommandsProvider } from "@/lib/commands/commands";
import { usePathNavigation } from "@/lib/nav/path-navigation";
import { routeToPath } from "@/lib/nav/routes";

import { AppShell } from "./app-shell";
import { LeaveGuardProvider } from "./leave-guard";
import { PageSkeleton } from "./page-skeleton";

/** Where the server's API lives, for the browser. */
const API_BASE_URL = "/api/v1";
/** Where the app lives; every screen is a path under it. */
export const APP_BASE_PATH = "/app";
const DATA_EXPORT = { kind: "link", url: `${API_BASE_URL}/export` } as const;

type MeResponse = { user: { id: string; name: string }; workspace: { name: string } };

/**
 * The app on the server (LLD-frontend 2): the same screens as the demo, with the HTTP repository
 * in place of browser storage. It starts by asking the server who is using it. Screens are paths
 * under /app (src/lib/nav/path-navigation.ts), so a link or a refresh lands on the same screen;
 * old links with # are turned into paths.
 */
export function ServerApp() {
  const navigation = usePathNavigation(APP_BASE_PATH);
  const [repositories] = useState(() => createHttpRepositories({ baseUrl: API_BASE_URL }));
  const [queryClient] = useState(createQueryClient);

  return (
    <RepositoryProvider value={repositories}>
      <QueryClientProvider client={queryClient}>
        <WhoIsThis>
          {(me) => (
            <SessionProvider value={me}>
              <DataExportProvider value={DATA_EXPORT}>
                <LeaveGuardProvider navigation={navigation}>
                  <ToastProvider>
                    <TooltipProvider>
                      <CommandsProvider>
                        <AppShell>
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
              </DataExportProvider>
            </SessionProvider>
          )}
        </WhoIsThis>
      </QueryClientProvider>
    </RepositoryProvider>
  );
}

/** Asks the server who is using the app, and shows the app once it has answered. */
function WhoIsThis({ children }: { children: (me: Me) => React.ReactNode }) {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async (): Promise<Me> => {
      const response = await fetch(`${API_BASE_URL}/me`);
      if (!response.ok) throw new Error(`The server answered ${response.status}`);
      const body = (await response.json()) as MeResponse;
      return { id: body.user.id, name: body.user.name, workspaceName: body.workspace.name };
    },
    staleTime: Infinity,
    // The person can press Try again; no waiting behind silent retries.
    retry: false,
  });
  if (me.isPending) return <PageSkeleton />;
  if (me.isError) {
    return (
      <div className="mx-auto max-w-(--width-page) px-4 py-12">
        <LoadError error={me.error} onRetry={() => me.refetch()} />
      </div>
    );
  }
  return <>{children(me.data)}</>;
}
