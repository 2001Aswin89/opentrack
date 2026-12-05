import type { TaskFilter } from "./schemas/task";

/**
 * A task filter as a query string, and back (LLD-backend 6.3: `GET /tasks`, `GET /projects/{id}/board`).
 * Lists are comma separated. The client builds it, the server reads it, so they cannot disagree.
 * Values are checked afterwards by the filter's schema; this only splits text into the right shapes.
 */

const LIST_KEYS = ["statusIds", "priority", "labelId"] as const;
const TEXT_KEYS = [
  "statusId",
  "assigneeId",
  "q",
  "due",
  "today",
  "parentId",
  "sort",
  "dir",
] as const;

export function filterToSearch(
  filter: Partial<TaskFilter>,
  extra: Record<string, string | number | undefined> = {},
): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.projectId) params.set("projectId", filter.projectId);
  for (const key of TEXT_KEYS) {
    const value = filter[key];
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  for (const key of LIST_KEYS) {
    const values = filter[key];
    // An empty list means "no filter", so it is left out.
    if (values && values.length > 0) params.set(key, values.join(","));
  }
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params;
}

/** The filter in a query string, and the paging values that came with it. */
export function searchToFilter(params: URLSearchParams): {
  filter: Record<string, unknown>;
  limit: number | undefined;
  cursor: string | undefined;
  perColumn: number | undefined;
} {
  const filter: Record<string, unknown> = {};
  for (const key of ["projectId", ...TEXT_KEYS]) {
    const value = params.get(key);
    if (value !== null && value !== "") filter[key] = value;
  }
  for (const key of LIST_KEYS) {
    const value = params.get(key);
    if (value === null || value === "") continue;
    const items = value.split(",");
    // Priorities are numbers; anything else stays text and fails the schema with a clear error.
    filter[key] =
      key === "priority" ? items.map((item) => (item === "" ? NaN : Number(item))) : items;
  }
  const number = (name: string) => {
    const value = params.get(name);
    return value === null || value === "" ? undefined : Number(value);
  };
  return {
    filter,
    limit: number("limit"),
    cursor: params.get("cursor") ?? undefined,
    perColumn: number("perColumn"),
  };
}
