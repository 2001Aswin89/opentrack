"use client";

import { QueryClientProvider, useQuery, type QueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { AccountProvider, type Account } from "@/client/account";
import { DataExportProvider } from "@/client/data-export";
import { createAuthClient, type AuthClient } from "@/client/http/auth-client";
import { createTeamClient } from "@/client/http/team-client";
import { createHttpRepositories } from "@/client/http/http-repositories";
import { RepositoryProvider } from "@/client/provider";
import { createQueryClient } from "@/client/query";
import { SessionProvider, type Me } from "@/client/session";
import { TeamProvider } from "@/client/team";
import { ErrorBoundary } from "@/components/error-boundary";
import { LoadError } from "@/components/ui/load-error";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DemoOutlet } from "@/demo/demo-outlet";
import { SetupScreen, SignInScreen } from "@/features/account/auth-screens";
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
const ME_KEY = ["me"] as const;

type Signed = { me: Me; email: string | null };

/**
 * After signing in, out or setting up: forget everything loaded for the last person, then ask the
 * server again who is using the app.
 */
async function startOver(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
  await queryClient.refetchQueries({ queryKey: ME_KEY });
}

/**
 * The app on the server (LLD-frontend 2): the same screens as the demo, with the HTTP repository
 * in place of browser storage. It starts by asking the server who is using it: nobody yet shows
 * first-run setup or sign-in (TEST-PLAN S58-09). Screens are paths under /app
 * (src/lib/nav/path-navigation.ts), so a link or a refresh lands on the same screen, also after
 * signing in; old links with # are turned into paths.
 */
export function ServerApp() {
  const navigation = usePathNavigation(APP_BASE_PATH);
  const [queryClient] = useState(createQueryClient);
  const [auth] = useState(() => createAuthClient(API_BASE_URL));
  const [team] = useState(() => createTeamClient(API_BASE_URL));
  const [repositories] = useState(() =>
    createHttpRepositories({
      baseUrl: API_BASE_URL,
      // A session that ended (signed out elsewhere, 30 days unused) leads back to sign-in.
      onUnauthenticated: () => void queryClient.invalidateQueries({ queryKey: ME_KEY }),
    }),
  );

  return (
    <RepositoryProvider value={repositories}>
      <QueryClientProvider client={queryClient}>
        <WhoIsThis auth={auth} onSignedIn={() => startOver(queryClient)}>
          {({ me, email }) => (
            <SessionProvider value={me}>
              <AccountProvider value={accountOf(auth, email, () => startOver(queryClient))}>
                <TeamProvider value={team}>
                  <DataExportProvider value={DATA_EXPORT}>
                    <LeaveGuardProvider navigation={navigation}>
                      <ToastProvider>
                        <TooltipProvider>
                          <CommandsProvider>
                            <AppShell>
                              <ErrorBoundary
                                resetKey={
                                  navigation.ready ? routeToPath(navigation.route) : "loading"
                                }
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
                </TeamProvider>
              </AccountProvider>
            </SessionProvider>
          )}
        </WhoIsThis>
      </QueryClientProvider>
    </RepositoryProvider>
  );
}

function accountOf(
  auth: AuthClient,
  email: string | null,
  startAgain: () => Promise<void>,
): Account {
  return {
    email,
    signOut: async () => {
      await auth.signOut();
      await startAgain();
    },
    changePassword: auth.changePassword,
  };
}

/**
 * Asks the server who is using the app, and shows the app once it has answered; with nobody
 * signed in, first-run setup on a new instance and sign-in otherwise.
 */
function WhoIsThis({
  auth,
  onSignedIn,
  children,
}: {
  auth: AuthClient;
  onSignedIn: () => Promise<void>;
  children: (signed: Signed) => React.ReactNode;
}) {
  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: async (): Promise<Signed | null> => {
      const answer = await auth.me();
      if (!answer) return null;
      return {
        me: {
          id: answer.user.id,
          name: answer.user.name,
          workspaceName: answer.workspace.name,
          role: answer.role,
        },
        email: answer.user.email,
      };
    },
    staleTime: Infinity,
    // The person can press Try again; no waiting behind silent retries.
    retry: false,
  });
  const setup = useQuery({
    queryKey: ["setup-status"],
    queryFn: auth.setupStatus,
    enabled: me.data === null,
    retry: false,
  });

  const failed = me.isError ? me : setup.isError ? setup : null;
  if (failed) {
    return (
      <div className="mx-auto max-w-(--width-page) px-4 py-12">
        <LoadError error={failed.error} onRetry={() => failed.refetch()} />
      </div>
    );
  }
  if (me.isPending) return <PageSkeleton />;
  if (me.data) return <>{children(me.data)}</>;
  if (!setup.data) return <PageSkeleton />;
  return setup.data.needsSetup ? (
    <SetupScreen auth={auth} onDone={() => void onSignedIn()} />
  ) : (
    <SignInScreen auth={auth} onDone={() => void onSignedIn()} />
  );
}
