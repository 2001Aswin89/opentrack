"use client";

import { useMemo, useSyncExternalStore } from "react";

import type { NavigateOptions, Navigation } from "./navigation";
import { pathToRoute, routeToLocation, type Route, type SearchInit } from "./routes";

/**
 * Hash-based navigation for the static demo: "/#/projects/WEB/board?task=WEB-12".
 * The server only ever serves index.html, so refreshes and deep links work on any static host.
 */

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

const getSnapshot = (): string | null => window.location.hash;
/** Null on the server and during hydration: the hash is unknown there. */
const getServerSnapshot = (): string | null => null;

export function parseHash(hash: string): { route: Route; search: URLSearchParams } {
  const location = hash.replace(/^#/, "") || "/";
  const queryStart = location.indexOf("?");
  const path = queryStart === -1 ? location : location.slice(0, queryStart);
  const query = queryStart === -1 ? "" : location.slice(queryStart + 1);
  return { route: pathToRoute(path), search: new URLSearchParams(query) };
}

export function hashHref(route: Route, search?: SearchInit): string {
  return `#${routeToLocation(route, search)}`;
}

export function useHashNavigation(): Navigation {
  const hash = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return useMemo(() => {
    const { route, search } = parseHash(hash ?? "");
    return {
      ready: hash !== null,
      route,
      search,
      href: hashHref,
      navigate(to: Route, options?: NavigateOptions) {
        const target = hashHref(to, options?.search);
        if (options?.replace) {
          // Not history.replaceState: Next.js patches it and later writes its own copy of the URL
          // back, which could undo a navigation made in between (a click straight after typing).
          window.location.replace(target);
          // The real event comes a moment later; this one updates the screen at once.
          window.dispatchEvent(new HashChangeEvent("hashchange"));
        } else {
          window.location.hash = target;
        }
      },
    };
  }, [hash]);
}
