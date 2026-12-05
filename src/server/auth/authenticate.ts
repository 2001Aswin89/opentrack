import { AppError } from "@/shared/errors";

import type { Pool } from "../data/client";
import type { Caller } from "../http/api";

import { findSession } from "./accounts";
import { readSessionToken } from "./cookies";

/**
 * Who is calling (LLD-backend 5.2; TEST-PLAN S58-05): the person whose session cookie the request
 * carries, in their workspace. No session, or one that ended, is `unauthenticated`.
 */
export function sessionAuthenticator(options: {
  pool: Pool;
  now: () => Date;
}): (request: Request) => Promise<Caller> {
  return async (request) => {
    const token = readSessionToken(request);
    const principal = token ? await findSession(options.pool, token, options) : null;
    if (!principal) throw new AppError("unauthenticated", "Not signed in");
    return {
      workspaceId: principal.workspaceId,
      actorId: principal.userId,
      name: principal.name,
      email: principal.email,
      role: principal.role,
    };
  };
}
