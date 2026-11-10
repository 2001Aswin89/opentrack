import { AppError, ERROR_CODES, type ErrorCode, type FieldError } from "@/shared/errors";
import type { Member } from "@/shared/schemas/member";
import type { Task } from "@/shared/schemas/task";
import { filterToSearch } from "@/shared/task-query";

import type { Page, Repositories } from "../repositories";

/**
 * The repositories over the server's HTTP API (LLD-frontend 3.2, LLD-backend 6.3): the same
 * interfaces the browser store implements, so the screens do not know which one they have.
 * `fetch` is injectable, so tests can wire it straight into the API handler.
 */

export type HttpOptions = {
  /** Where the API lives, e.g. "/api/v1" in the browser or "http://localhost:3000/api/v1". */
  baseUrl: string;
  fetch?: typeof fetch;
  /** Called when the server says the session has ended, so the app can ask to sign in again. */
  onUnauthenticated?: () => void;
};

type Query = Record<string, string | number | boolean | undefined> | URLSearchParams;

const isErrorCode = (value: unknown): value is ErrorCode =>
  typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value);

/** A failed response as the error the UI already understands. */
export async function toError(response: Response): Promise<AppError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  const problem = (body ?? {}) as { code?: unknown; title?: unknown; errors?: unknown };
  const code = isErrorCode(problem.code) ? problem.code : "internal_error";
  const errors = Array.isArray(problem.errors) ? (problem.errors as FieldError[]) : [];
  return new AppError(code, typeof problem.title === "string" ? problem.title : undefined, errors);
}

export function createHttpRepositories(options: HttpOptions): Repositories {
  const fetcher = options.fetch ?? ((...args) => fetch(...args));
  const base = options.baseUrl.replace(/\/$/, "");

  async function call<T>(
    method: string,
    path: string,
    init: { query?: Query; body?: unknown } = {},
  ): Promise<T> {
    const search = new URLSearchParams(
      init.query instanceof URLSearchParams
        ? init.query
        : Object.entries(init.query ?? {}).flatMap(([key, value]) =>
            value === undefined || value === false ? [] : [[key, String(value)]],
          ),
    ).toString();
    let response: Response;
    try {
      response = await fetcher(`${base}${path}${search ? `?${search}` : ""}`, {
        method,
        headers: init.body === undefined ? undefined : { "content-type": "application/json" },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
    } catch {
      // No answer at all: offline, or the server is down.
      throw new AppError("internal_error", "The server could not be reached");
    }
    if (!response.ok) {
      const error = await toError(response);
      if (error.code === "unauthenticated") options.onUnauthenticated?.();
      throw error;
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  const id = encodeURIComponent;

  return {
    projects: {
      list: (listOptions) =>
        call<Page<never>>("GET", "/projects", {
          query: {
            archived: listOptions?.archived,
            include: listOptions?.includeCounts ? "counts" : undefined,
          },
        }),
      get: (idOrKey) => call("GET", `/projects/${id(idOrKey)}`),
      create: (input) => call("POST", "/projects", { body: input }),
      update: (projectId, input) => call("PATCH", `/projects/${id(projectId)}`, { body: input }),
      setArchived: (projectId, archived) =>
        call("POST", `/projects/${id(projectId)}/${archived ? "archive" : "unarchive"}`),
      board: (projectIdOrKey, filter, perColumn) =>
        call("GET", `/projects/${id(projectIdOrKey)}/board`, {
          query: filterToSearch(filter ?? {}, { perColumn }),
        }),
    },
    statuses: {
      create: (projectId, input) =>
        call("POST", `/projects/${id(projectId)}/statuses`, { body: input }),
      reorder: (statusId, input) =>
        call("POST", `/statuses/${id(statusId)}/reorder`, { body: input }),
      update: (statusId, input) => call("PATCH", `/statuses/${id(statusId)}`, { body: input }),
      remove: (statusId, input) => call("DELETE", `/statuses/${id(statusId)}`, { body: input }),
    },
    tasks: {
      list: (filter, listOptions) =>
        call("GET", "/tasks", {
          query: filterToSearch(filter, { limit: listOptions?.limit, cursor: listOptions?.cursor }),
        }),
      counts: (filter, by) =>
        call("GET", "/tasks/counts", { query: filterToSearch(filter, { by }) }),
      upcoming: async (query) =>
        (
          await call<Page<Task>>("GET", "/tasks/upcoming", {
            query: { today: query.today, days: String(query.days) },
          })
        ).data,
      get: (taskId) => call("GET", `/tasks/${id(taskId)}`),
      getByKey: (key) => call("GET", `/tasks/by-key/${id(key)}`),
      create: (input) => call("POST", "/tasks", { body: input }),
      update: (taskId, input) => call("PATCH", `/tasks/${id(taskId)}`, { body: input }),
      move: (taskId, input) => call("POST", `/tasks/${id(taskId)}/move`, { body: input }),
      remove: (taskId) => call("DELETE", `/tasks/${id(taskId)}`),
      restore: (taskId) => call("POST", `/tasks/${id(taskId)}/restore`),
      setLabels: (taskId, labelIds) =>
        call("PUT", `/tasks/${id(taskId)}/labels`, { body: { labelIds } }),
      activity: async (taskId) =>
        (await call<Page<never>>("GET", `/tasks/${id(taskId)}/activity`)).data,
    },
    labels: {
      list: async (listOptions) =>
        (
          await call<Page<never>>("GET", "/labels", {
            query: { include: listOptions?.includeCounts ? "counts" : undefined },
          })
        ).data,
      create: (input) => call("POST", "/labels", { body: input }),
      update: (labelId, input) => call("PATCH", `/labels/${id(labelId)}`, { body: input }),
      remove: (labelId) => call("DELETE", `/labels/${id(labelId)}`),
    },
    comments: {
      list: (taskId, listOptions) =>
        call("GET", `/tasks/${id(taskId)}/comments`, {
          query: { limit: listOptions?.limit, cursor: listOptions?.cursor },
        }),
      create: (taskId, input) => call("POST", `/tasks/${id(taskId)}/comments`, { body: input }),
      update: (commentId, input) => call("PATCH", `/comments/${id(commentId)}`, { body: input }),
      remove: (commentId) => call("DELETE", `/comments/${id(commentId)}`),
    },
    members: {
      list: async () => (await call<Page<Member>>("GET", "/members")).data,
    },
  };
}
