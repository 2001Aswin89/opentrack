import type { Route, SearchInit } from "./routes";

export type NavigateOptions = {
  /** Replace the current history entry instead of adding one (filters, sorting). */
  replace?: boolean;
  search?: SearchInit;
};

/**
 * What screens may know about navigation. Screens depend on this interface only; the real app
 * provides a Next.js router implementation and the static demo a hash-router implementation
 * (docs/LLD-frontend.md section 2.1).
 */
export interface Navigation {
  /**
   * False while the address is not known yet: the static demo's prebuilt page cannot see the part
   * after "#", so the first render waits for the browser. Always true with a server router.
   */
  readonly ready: boolean;
  readonly route: Route;
  readonly search: URLSearchParams;
  /** A real href for <a> elements, so Cmd/Ctrl+click and middle-click open new tabs. */
  href(route: Route, search?: SearchInit): string;
  navigate(route: Route, options?: NavigateOptions): void;
}
