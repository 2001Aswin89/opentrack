/**
 * The app's routes, defined once. Both navigation implementations (the Next.js router in the
 * real app and the hash router in the static demo) format and parse paths through these
 * functions, so screens never build URLs by hand.
 */

export const PROJECT_VIEWS = ["list", "board"] as const;
export type ProjectView = (typeof PROJECT_VIEWS)[number];

export type Route =
  | { name: "home" }
  /** What is due across every project (TEST-PLAN S50-04). */
  | { name: "upcoming" }
  /** Without a view, the screen chooses: the board on wider screens, the list on phones. */
  | { name: "project"; key: string; view?: ProjectView }
  | { name: "project-settings"; key: string }
  | { name: "settings" }
  | { name: "kitchen-sink" }
  | { name: "not-found"; path: string };

export type SearchInit = Record<string, string | undefined> | URLSearchParams;

export function routeToPath(route: Route): string {
  switch (route.name) {
    case "home":
      return "/";
    case "upcoming":
      return "/upcoming";
    case "project":
      return route.view
        ? `/projects/${encodeURIComponent(route.key)}/${route.view}`
        : `/projects/${encodeURIComponent(route.key)}`;
    case "project-settings":
      return `/projects/${encodeURIComponent(route.key)}/settings`;
    case "settings":
      return "/settings";
    case "kitchen-sink":
      return "/dev/ui";
    case "not-found":
      return route.path;
  }
}

function isProjectView(value: string | undefined): value is ProjectView {
  return (PROJECT_VIEWS as readonly string[]).includes(value ?? "");
}

export function pathToRoute(path: string): Route {
  const clean = path.split(/[?#]/)[0] ?? "/";
  const segments = clean.split("/").filter(Boolean).map(decodeURIComponent);

  if (segments.length === 0) return { name: "home" };

  const [first, second, third] = segments;
  // Every project's address starts with /projects, so that address alone is the project list
  // (S44-03), as people expect when they shorten one.
  if (first === "projects" && segments.length === 1) return { name: "home" };
  if (first === "projects" && second && segments.length <= 3) {
    if (third === undefined) return { name: "project", key: second };
    if (isProjectView(third)) return { name: "project", key: second, view: third };
    if (third === "settings") return { name: "project-settings", key: second };
  }
  if (first === "settings" && segments.length === 1) return { name: "settings" };
  if (first === "upcoming" && segments.length === 1) return { name: "upcoming" };
  if (first === "dev" && second === "ui" && segments.length === 2) {
    return { name: "kitchen-sink" };
  }
  return { name: "not-found", path: clean };
}

export function toSearchParams(search?: SearchInit): URLSearchParams {
  if (!search) return new URLSearchParams();
  if (search instanceof URLSearchParams) return new URLSearchParams(search);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined && value !== "") params.set(key, value);
  }
  return params;
}

/** Path plus query string, e.g. "/projects/WEB/board?task=WEB-12". */
export function routeToLocation(route: Route, search?: SearchInit): string {
  const query = toSearchParams(search).toString();
  return query ? `${routeToPath(route)}?${query}` : routeToPath(route);
}
