import type { MessageKey } from "@/lib/i18n";
import { can } from "@/shared/domain/permissions";
import { AppError } from "@/shared/errors";
import { searchToFilter } from "@/shared/task-query";
import type { ReorderStatusInput } from "@/shared/schemas/status";
import {
  TASK_COUNT_GROUPS,
  UPCOMING_DEFAULT_DAYS,
  type TaskCountGroup,
  type TaskFilter,
} from "@/shared/schemas/task";

import type { Pool } from "../data/client";
import {
  board,
  createProject,
  getProject,
  listProjects,
  setProjectArchived,
  updateProject,
} from "../services/project.service";
import {
  createComment,
  deleteComment,
  listComments,
  updateComment,
} from "../services/comment.service";
import { createLabel, deleteLabel, listLabels, updateLabel } from "../services/label.service";
import {
  createStatus,
  deleteStatus,
  reorderStatus,
  updateStatus,
} from "../services/status.service";
import {
  countTasks,
  upcomingTasks,
  createTask,
  getTask,
  getTaskByKey,
  listTasks,
  moveTask,
  removeTask,
  restoreTask,
  setTaskLabelIds,
  taskActivity,
  updateTask,
} from "../services/task.service";
import type { ServiceContext } from "../services/context";
import { exportWorkspace } from "../export/export";

import type { Role } from "../auth/accounts";

import { API_DOCS, API_SCHEMAS } from "./api-docs";
import { authRoutes } from "./auth-routes";
import { teamRoutes } from "./team-routes";
import { buildOpenApi } from "./openapi";
import { problemResponse } from "./problem";
import { ROUTE_PERMISSIONS } from "./route-permissions";
import type { RateLimiter } from "./rate-limit";
import { noContent, object, ok, page, type Result } from "./result";
import { findRoute, type Route } from "./router";

/**
 * The HTTP API (LLD-backend 1.2, 6.3), written over the standard `Request` and `Response` so it
 * runs inside Next.js route handlers and, in tests, directly against Postgres.
 *
 * Every request gets an id, is origin-checked when it changes something, has its body read within
 * a size cap, is resolved to a workspace and a person (`authenticate`: the session, from sign-in),
 * is rate limited, runs one service call (one transaction), and leaves as JSON or
 * `application/problem+json`.
 */

/** Who is calling and for which workspace (LLD-backend 5.2). */
export type Caller = {
  workspaceId: string;
  actorId: string | null;
  /** What to call the person; the single-user stand-in of the tests says "You". */
  name?: string;
  email?: string;
  role?: Role;
};

export type ApiDeps = {
  pool: Pool;
  /** Who is calling; throws `unauthenticated` without a session (src/server/auth). */
  authenticate: (request: Request) => Promise<Caller>;
  /** `SETUP_TOKEN` when the operator set one (TEST-PLAN S58-03). */
  setupToken?: string;
  /** How long an invite link works (`INVITE_TTL_HOURS`; S61-02). */
  inviteTtlHours?: number;
  now: () => Date;
  newId: () => string;
  translate: (key: MessageKey) => string;
  /** Behind a reverse proxy, the original host is in `x-forwarded-host`. */
  trustProxy: boolean;
  version: string;
  /** Without one, requests are not limited. */
  rateLimiter?: RateLimiter;
  /** Per person per minute (sign-in: per 10 minutes); 0 turns a limit off. */
  rateLimits?: {
    readPerMinute: number;
    writePerMinute: number;
    exportPerMinute?: number;
    signInPerTenMinutes?: number;
  };
  /** Called for requests that failed unexpectedly, so the host can log them. */
  onError?: (error: unknown, requestId: string) => void;
};

export type Input = {
  request: Request;
  caller: Caller;
  ctx: ServiceContext;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
};
export type Handler = (input: Input, deps: ApiDeps) => Promise<Result | undefined>;

const MAX_BODY_BYTES = 1_000_000;
const API_PREFIX = "/api/v1";
const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

const bool = (query: URLSearchParams, name: string) => query.get(name) === "true";

/** The filter and paging in a query string, or `bad_request` for a number that is not one. */
function listing(query: URLSearchParams) {
  const read = searchToFilter(query);
  for (const value of [read.limit, read.perColumn]) {
    if (value !== undefined && !Number.isFinite(value)) {
      throw new AppError("bad_request", "Invalid number in the query");
    }
  }
  return read;
}

function countGroup(query: URLSearchParams): TaskCountGroup {
  const by = query.get("by") ?? "status";
  const group = TASK_COUNT_GROUPS.find((option) => option === by);
  if (!group) throw new AppError("bad_request", "by must be status or priority");
  return group;
}

export const API_TITLE = "Plotstead API";

const routes: Route<Handler>[] = [
  // ----- health (public)
  { method: "GET", pattern: "/healthz", isPublic: true, handler: async () => ok({ status: "ok" }) },
  {
    method: "GET",
    pattern: "/readyz",
    isPublic: true,
    handler: async (_input, deps) => {
      await deps.pool.query("select 1");
      return ok({ status: "ready" });
    },
  },
  {
    method: "GET",
    pattern: "/version",
    isPublic: true,
    handler: async (_input, deps) => ok({ version: deps.version }),
  },
  {
    method: "GET",
    pattern: "/openapi.json",
    isPublic: true,
    handler: async (_input, deps) =>
      ok(
        buildOpenApi({
          title: API_TITLE,
          version: deps.version,
          routes,
          docs: API_DOCS,
          schemas: API_SCHEMAS,
          prefix: API_PREFIX,
        }),
      ),
  },

  // ----- signing in, setup and the account (src/server/http/auth-routes.ts)
  ...authRoutes,

  // ----- members and invite links (src/server/http/team-routes.ts)
  ...teamRoutes,

  // ----- who is calling
  {
    method: "GET",
    pattern: "/me",
    handler: async ({ ctx, caller }, deps) => {
      const { rows } = await deps.pool.query("select id, name from workspace where id = $1", [
        ctx.workspaceId,
      ]);
      return ok({
        user: { id: ctx.actorId, name: caller.name ?? "", email: caller.email ?? null },
        workspace: { id: String(rows[0]?.id), name: String(rows[0]?.name) },
        // One owner per instance until members exist (M2.5).
        role: caller.role ?? "owner",
      });
    },
  },

  // ----- export (LLD-backend 4.8); owners and admins once roles exist, the one person until then
  {
    method: "GET",
    pattern: "/export",
    handler: async ({ caller, ctx }, deps) => {
      limit(deps, "export", caller);
      const day = deps.now().toISOString().slice(0, 10);
      return {
        download: {
          filename: `plotstead-export-${day}.json`,
          chunks: exportWorkspace({
            pool: deps.pool,
            workspaceId: ctx.workspaceId,
            now: deps.now,
            appVersion: deps.version,
          }),
        },
      };
    },
  },

  // ----- projects
  {
    method: "GET",
    pattern: "/projects",
    handler: async ({ ctx, query }) =>
      page(
        await listProjects(ctx, {
          archived: bool(query, "archived"),
          includeCounts: query.get("include") === "counts",
        }),
      ),
  },
  {
    method: "POST",
    pattern: "/projects",
    handler: async ({ ctx, body }) => ok(await createProject(ctx, object(body)), 201),
  },
  {
    method: "GET",
    pattern: "/projects/:id/board",
    handler: async ({ ctx, params, query }) => {
      const { filter, perColumn } = listing(query);
      return ok(await board(ctx, params.id ?? "", filter, perColumn));
    },
  },
  {
    method: "POST",
    pattern: "/projects/:id/archive",
    handler: async ({ ctx, params }) => ok(await setProjectArchived(ctx, params.id ?? "", true)),
  },
  {
    method: "POST",
    pattern: "/projects/:id/unarchive",
    handler: async ({ ctx, params }) => ok(await setProjectArchived(ctx, params.id ?? "", false)),
  },
  {
    method: "POST",
    pattern: "/projects/:id/statuses/reorder",
    handler: async ({ ctx, body }) => {
      const { statusId, ...place } = object<Record<string, unknown> & ReorderStatusInput>(body);
      return ok(await reorderStatus(ctx, String(statusId ?? ""), place));
    },
  },
  {
    method: "POST",
    pattern: "/projects/:id/statuses",
    handler: async ({ ctx, params, body }) =>
      ok(await createStatus(ctx, params.id ?? "", object(body)), 201),
  },
  {
    method: "GET",
    pattern: "/projects/:id",
    handler: async ({ ctx, params }) => ok(await getProject(ctx, params.id ?? "")),
  },
  {
    method: "PATCH",
    pattern: "/projects/:id",
    handler: async ({ ctx, params, body }) =>
      ok(await updateProject(ctx, params.id ?? "", object(body))),
  },

  // ----- statuses
  {
    // The same as /projects/:id/statuses/reorder, for a caller that holds only the status id.
    method: "POST",
    pattern: "/statuses/:id/reorder",
    handler: async ({ ctx, params, body }) =>
      ok(await reorderStatus(ctx, params.id ?? "", object(body))),
  },
  {
    method: "PATCH",
    pattern: "/statuses/:id",
    handler: async ({ ctx, params, body }) =>
      ok(await updateStatus(ctx, params.id ?? "", object(body))),
  },
  {
    method: "DELETE",
    pattern: "/statuses/:id",
    handler: async ({ ctx, params, body }) => {
      await deleteStatus(ctx, params.id ?? "", object(body));
      return noContent;
    },
  },

  // ----- tasks
  {
    method: "GET",
    pattern: "/tasks/counts",
    handler: async ({ ctx, query }) =>
      ok(await countTasks(ctx, listing(query).filter as TaskFilter, countGroup(query))),
  },
  {
    method: "GET",
    pattern: "/tasks/upcoming",
    handler: async ({ ctx, query }) =>
      page(
        await upcomingTasks(ctx, {
          today: query.get("today") ?? "",
          days: query.has("days") ? Number(query.get("days")) : UPCOMING_DEFAULT_DAYS,
        }),
      ),
  },
  {
    method: "GET",
    pattern: "/tasks/by-key/:key",
    handler: async ({ ctx, params }) => ok(await getTaskByKey(ctx, params.key ?? "")),
  },
  {
    method: "GET",
    pattern: "/tasks",
    handler: async ({ ctx, query }) => {
      const { filter, limit, cursor } = listing(query);
      return ok(await listTasks(ctx, filter as TaskFilter, { limit, cursor }));
    },
  },
  {
    method: "POST",
    pattern: "/tasks",
    handler: async ({ ctx, body }) => ok(await createTask(ctx, object(body)), 201),
  },
  {
    method: "GET",
    pattern: "/tasks/:id/activity",
    handler: async ({ ctx, params }) => page(await taskActivity(ctx, params.id ?? "")),
  },
  {
    method: "GET",
    pattern: "/tasks/:id/comments",
    handler: async ({ ctx, params, query }) => {
      const { limit, cursor } = listing(query);
      return ok(await listComments(ctx, params.id ?? "", { limit, cursor }));
    },
  },
  {
    method: "POST",
    pattern: "/tasks/:id/comments",
    handler: async ({ ctx, params, body }) =>
      ok(await createComment(ctx, params.id ?? "", object(body)), 201),
  },
  {
    method: "POST",
    pattern: "/tasks/:id/move",
    handler: async ({ ctx, params, body }) =>
      ok(await moveTask(ctx, params.id ?? "", object(body))),
  },
  {
    method: "POST",
    pattern: "/tasks/:id/restore",
    handler: async ({ ctx, params }) => ok(await restoreTask(ctx, params.id ?? "")),
  },
  {
    method: "PUT",
    pattern: "/tasks/:id/labels",
    handler: async ({ ctx, params, body }) => {
      const { labelIds } = object<{ labelIds?: unknown }>(body);
      if (!Array.isArray(labelIds)) {
        throw new AppError("validation_failed", "labelIds must be a list", [
          { path: "labelIds", message: "required" },
        ]);
      }
      return ok(await setTaskLabelIds(ctx, params.id ?? "", labelIds.map(String)));
    },
  },
  {
    method: "GET",
    pattern: "/tasks/:id",
    handler: async ({ ctx, params }) => ok(await getTask(ctx, params.id ?? "")),
  },
  {
    method: "PATCH",
    pattern: "/tasks/:id",
    handler: async ({ ctx, params, body }) =>
      ok(await updateTask(ctx, params.id ?? "", object(body))),
  },
  {
    method: "DELETE",
    pattern: "/tasks/:id",
    handler: async ({ ctx, params }) => {
      await removeTask(ctx, params.id ?? "");
      return noContent;
    },
  },

  // ----- comments
  {
    method: "PATCH",
    pattern: "/comments/:id",
    handler: async ({ ctx, params, body }) =>
      ok(await updateComment(ctx, params.id ?? "", object(body))),
  },
  {
    method: "DELETE",
    pattern: "/comments/:id",
    handler: async ({ ctx, params }) => {
      await deleteComment(ctx, params.id ?? "");
      return noContent;
    },
  },

  // ----- labels
  {
    method: "GET",
    pattern: "/labels",
    handler: async ({ ctx, query }) =>
      page(await listLabels(ctx, { includeCounts: query.get("include") === "counts" })),
  },
  {
    method: "POST",
    pattern: "/labels",
    handler: async ({ ctx, body }) => ok(await createLabel(ctx, object(body)), 201),
  },
  {
    method: "PATCH",
    pattern: "/labels/:id",
    handler: async ({ ctx, params, body }) =>
      ok(await updateLabel(ctx, params.id ?? "", object(body))),
  },
  {
    method: "DELETE",
    pattern: "/labels/:id",
    handler: async ({ ctx, params }) => {
      await deleteLabel(ctx, params.id ?? "");
      return noContent;
    },
  },
];

/** The routes, for the OpenAPI document and its tests. */
export const apiRoutes: readonly Route<Handler>[] = routes;

/** A request that changes something must come from this site (LLD-backend 5.3). */
function sameOrigin(request: Request, trustProxy: boolean): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true; // not a browser page: scripts and tools send none
  const forwarded = trustProxy ? request.headers.get("x-forwarded-host") : null;
  const host = forwarded ?? request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function readBody(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) throw new AppError("payload_too_large", "Request body too large");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES)
    throw new AppError("payload_too_large", "Request body too large");
  if (text.trim() === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("bad_request", "The body is not valid JSON");
  }
}

const MINUTE_MS = 60_000;

function limit(deps: ApiDeps, kind: "read" | "write" | "export", caller: Caller) {
  if (!deps.rateLimiter || !deps.rateLimits) return;
  const perMinute = {
    read: deps.rateLimits.readPerMinute,
    write: deps.rateLimits.writePerMinute,
    export: deps.rateLimits.exportPerMinute ?? 0,
  }[kind];
  if (perMinute === 0) return;
  // An export reads the whole workspace, so its limit is the workspace's, not one person's.
  const who = kind === "export" ? "" : (caller.actorId ?? "");
  const result = deps.rateLimiter.take(`${kind}:${caller.workspaceId}:${who}`, {
    limit: perMinute,
    perMs: MINUTE_MS,
  });
  if (!result.allowed) {
    throw new AppError("rate_limited", "Too many requests", [], result.retryAfterSeconds);
  }
}

/**
 * A file to save, streamed as it is produced. The first chunk is read before answering, so a
 * failure at the start (no database) is still an error response rather than a broken file.
 */
async function downloadResponse(
  download: NonNullable<Result["download"]>,
  headers: Headers,
): Promise<Response> {
  const { chunks } = download;
  const first = await chunks.next();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      if (first.done) controller.close();
      else controller.enqueue(encoder.encode(first.value));
    },
    async pull(controller) {
      const next = await chunks.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
  headers.set("content-type", "application/json");
  headers.set("content-disposition", `attachment; filename="${download.filename}"`);
  return new Response(stream, { status: 200, headers });
}

/** The API as one function: a request in, a response out. */
export function createApi(deps: ApiDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    const given = request.headers.get("x-request-id");
    const requestId = given && REQUEST_ID.test(given) ? given : deps.newId();
    const fail = (error: unknown) => {
      const { response, unexpected } = problemResponse(error, requestId);
      if (unexpected) deps.onError?.(error, requestId);
      return response;
    };

    try {
      const url = new URL(request.url);
      const index = url.pathname.indexOf(API_PREFIX);
      const path = index === -1 ? url.pathname : url.pathname.slice(index + API_PREFIX.length);
      const match = findRoute(routes, request.method, path);
      if (!match) throw new AppError("not_found", `No route ${request.method} ${path}`);

      const changes = !["GET", "HEAD", "OPTIONS"].includes(request.method);
      if (changes && !sameOrigin(request, deps.trustProxy)) {
        throw new AppError("forbidden", "Cross-site request refused");
      }
      const body = changes ? await readBody(request) : undefined;
      const caller = match.route.isPublic
        ? { workspaceId: "", actorId: null }
        : await deps.authenticate(request);
      if (!match.route.isPublic) {
        // The permission table (S61-06). A caller without a role is a test's stand-in: owner.
        const action = ROUTE_PERMISSIONS[`${match.route.method} ${match.route.pattern}`];
        if (!action || !can(caller.role ?? "owner", action)) {
          throw new AppError("forbidden", "Not allowed for your role");
        }
        limit(deps, changes ? "write" : "read", caller);
      }
      const ctx: ServiceContext = {
        pool: deps.pool,
        workspaceId: caller.workspaceId,
        actorId: caller.actorId,
        role: caller.role,
        now: deps.now,
        newId: deps.newId,
        translate: deps.translate,
      };
      const result = await match.route.handler(
        { request, caller, ctx, params: match.params, query: url.searchParams, body },
        deps,
      );

      const headers = new Headers({
        "x-request-id": requestId,
        "cache-control": "no-store",
        "x-api-stability": "unstable",
      });
      for (const cookie of result?.cookies ?? []) headers.append("set-cookie", cookie);
      if (result?.download) return await downloadResponse(result.download, headers);
      if (result?.body === undefined) {
        return new Response(null, { status: result?.status ?? 204, headers });
      }
      headers.set("content-type", "application/json");
      return new Response(JSON.stringify(result.body), { status: result.status ?? 200, headers });
    } catch (error) {
      return fail(error);
    }
  };
}
