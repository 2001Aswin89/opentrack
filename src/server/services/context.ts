import type { MessageKey } from "@/lib/i18n";
import { AppError } from "@/shared/errors";
import type { Role } from "@/shared/schemas/member";

import { localIsoDate } from "@/shared/dates";

import type { Pool } from "../data/client";
import type { TaskQueryContext } from "../data/queries/tasks";

/**
 * What every service call needs (LLD-backend 1): the database pool, the workspace the request is
 * for, and the clock and id source, injected so tests can control them. The sign-in step adds
 * the person making the request; until then `actorId` is whatever the caller says.
 */
export type ServiceContext = {
  pool: Pool;
  workspaceId: string;
  now: () => Date;
  newId: () => string;
  /** Turns a message key into the instance's language, for the default status names. */
  translate: (key: MessageKey) => string;
  actorId: string | null;
  /** The caller's role, for rules about the thing itself (deleting others' comments, S61-06). */
  role?: Role;
};

/** The viewer's "today" and "me" for filters. Until workspaces have a time zone: the server's. */
export const queryContext = (ctx: ServiceContext): TaskQueryContext => ({
  workspaceId: ctx.workspaceId,
  today: localIsoDate(ctx.now()),
  actorId: ctx.actorId,
});

export const notFound = (what: string) => new AppError("not_found", `No ${what}`);

export const invalid = (path: string, message: string) =>
  new AppError("validation_failed", `Invalid ${path}`, [{ path, message }]);

/** Postgres error codes the services translate into application errors. */
export const UNIQUE_VIOLATION = "23505";

/** Whether `error` is a unique-constraint violation of the constraint named `constraint`. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const { code, constraint: name } = (error ?? {}) as { code?: string; constraint?: string };
  return code === UNIQUE_VIOLATION && name === constraint;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);
