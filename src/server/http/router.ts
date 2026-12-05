/**
 * A small router for the API: a method and a path pattern with `:name` parts. The first route
 * that matches wins, so a literal path such as `/tasks/counts` goes before `/tasks/:id`.
 */

export type Route<Handler> = {
  method: string;
  pattern: string;
  handler: Handler;
  isPublic?: boolean;
};

export type Match<Handler> = { route: Route<Handler>; params: Record<string, string> };

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const wanted = pattern.split("/").filter(Boolean);
  const given = path.split("/").filter(Boolean);
  if (wanted.length !== given.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of wanted.entries()) {
    const value = given[index] ?? "";
    if (part.startsWith(":")) {
      try {
        params[part.slice(1)] = decodeURIComponent(value);
      } catch {
        return null;
      }
    } else if (part !== value) {
      return null;
    }
  }
  return params;
}

export function findRoute<Handler>(
  routes: readonly Route<Handler>[],
  method: string,
  path: string,
): Match<Handler> | null {
  for (const route of routes) {
    if (route.method !== method) continue;
    const params = matchPath(route.pattern, path);
    if (params) return { route, params };
  }
  return null;
}
