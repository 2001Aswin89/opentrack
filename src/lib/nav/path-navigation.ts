"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

import type { NavigateOptions, Navigation } from "./navigation";
import { pathToRoute, routeToLocation, type Route, type SearchInit } from "./routes";

/**
 * Path-based navigation for the app on the server: "/app/projects/WEB/board?task=WEB-12". The
 * server answers every path under the base with the same page, so a link or a refresh lands on the
 * same screen. Moving between screens changes the address with the History API and never asks the
 * server for a page.
 */

/** Sent after this module changes the address, since pushState itself announces nothing. */
const CHANGE_EVENT = "plotstead:navigate";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

const getSnapshot = (): string => window.location.pathname + window.location.search;
const getServerSnapshot = (): string | null => null;

/** The route and query of an address under `basePath`; anything else is not found. */
export function parseLocation(
  basePath: string,
  location: string,
): { route: Route; search: URLSearchParams } {
  const queryStart = location.indexOf("?");
  const path = queryStart === -1 ? location : location.slice(0, queryStart);
  const query = queryStart === -1 ? "" : location.slice(queryStart + 1);
  const inside = path === basePath || path.startsWith(`${basePath}/`);
  const route = inside
    ? pathToRoute(path.slice(basePath.length) || "/")
    : ({ name: "not-found", path } as const);
  return { route, search: new URLSearchParams(query) };
}

export function pathHref(basePath: string, route: Route, search?: SearchInit): string {
  // The home screen is the base itself, without a trailing slash: "/app", "/app?q=x".
  const location = routeToLocation(route, search).replace(/^\/(?=\?|$)/, "");
  return basePath + location;
}

/**
 * An address from before the app had paths ("/app#/projects/WEB"), as its path form, or null
 * when the address has none. Old bookmarks and shared links keep working.
 */
export function legacyHashLocation(basePath: string, hash: string): string | null {
  if (!hash.startsWith("#/")) return null;
  const location = hash.slice(1);
  return location === "/" ? basePath : basePath + location;
}

export function usePathNavigation(basePath: string): Navigation {
  const location = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    const target = legacyHashLocation(basePath, window.location.hash);
    if (target === null) return;
    window.history.replaceState(window.history.state, "", target);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [basePath]);

  return useMemo(() => {
    const { route, search } = parseLocation(basePath, location ?? basePath);
    const href = (to: Route, query?: SearchInit) => pathHref(basePath, to, query);
    return {
      ready: location !== null,
      route,
      search,
      href,
      navigate(to: Route, options?: NavigateOptions) {
        const target = href(to, options?.search);
        if (options?.replace) window.history.replaceState(window.history.state, "", target);
        else window.history.pushState(window.history.state, "", target);
        window.dispatchEvent(new Event(CHANGE_EVENT));
      },
    };
  }, [basePath, location]);
}
