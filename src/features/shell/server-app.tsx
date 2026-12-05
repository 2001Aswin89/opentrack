"use client";

import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useState } from "react";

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
import { useHashNavigation } from "@/lib/nav/hash-navigation";
import { routeToPath } from "@/lib/nav/routes";

import { AppShell } from "./app-shell";
import { LeaveGuardProvider } from "./leave-guard";
import { PageSkeleton } from "./page-skeleton";

/** Where the server's API lives, for the browser. */
const API_BASE_URL = "/api/v1";

type MeResponse = { user: { id: string; name: string }; workspace: { name: string } };

/**
 * The app on the server (LLD-frontend 2): the same screens as the demo, with the HTTP repository
 * in place of browser storage. It starts by asking the server who is using it. Screens are chosen
 * by the address after the # for now, as in the demo, so a link or a refresh lands on the same
 * screen; routes without the # come with sign-in.
 */
export function ServerApp() {
  const navigation = useHashNavigation();
  const [repositories] = useState(() => createHttpRepositories({ baseUrl: API_BASE_URL }));
  const [queryClient] = useState(createQueryClient);

  return (
    <RepositoryProvider value={repositories}>
      <QueryClientProvider client={queryClient}>
        <WhoIsThis>
          {(me) => (
            <SessionProvider value={me}>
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
