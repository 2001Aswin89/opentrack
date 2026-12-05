import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

import { RepositoryProvider } from "@/client/provider";
import type { Repositories } from "@/client/repositories";
import { SessionProvider } from "@/client/session";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CommandsProvider } from "@/lib/commands/commands";
import { NavigationProvider } from "@/lib/nav/context";
import type { Navigation } from "@/lib/nav/navigation";
import { routeToLocation, toSearchParams, type Route } from "@/lib/nav/routes";

/**
 * Renders a component with the app's providers, for component tests (docs/TEST-PLAN.md, level C).
 * Uses a real in-browser data source, so tests exercise the same rules as the app.
 */

/** jsdom lacks a few browser APIs that Radix primitives call. */
function polyfillBrowser() {
  const proto = window.HTMLElement.prototype as unknown as Record<string, unknown>;
  proto.scrollIntoView ??= () => undefined;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => undefined;
  const w = window as unknown as Record<string, unknown>;
  w.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

export const TEST_ME = {
  id: "00000000-0000-7000-8000-000000000001",
  name: "Tester",
  workspaceName: "Test workspace",
};

export function renderWithApp(
  ui: ReactNode,
  options: { repositories: Repositories; route?: Route; search?: string },
) {
  polyfillBrowser();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const route: Route = options.route ?? { name: "home" };
  const navigations: string[] = [];
  const navigation: Navigation = {
    ready: true,
    route,
    search: new URLSearchParams(options.search ?? ""),
    href: (to, search) => `#${routeToLocation(to, search)}`,
    navigate: (to, opts) => {
      navigations.push(routeToLocation(to, toSearchParams(opts?.search)));
    },
  };
  const result = render(
    <SessionProvider value={TEST_ME}>
      <RepositoryProvider value={options.repositories}>
        <QueryClientProvider client={queryClient}>
          <NavigationProvider value={navigation}>
            <ToastProvider>
              <TooltipProvider>
                <CommandsProvider>{ui}</CommandsProvider>
              </TooltipProvider>
            </ToastProvider>
          </NavigationProvider>
        </QueryClientProvider>
      </RepositoryProvider>
    </SessionProvider>,
  );
  return { ...result, queryClient, navigations };
}
