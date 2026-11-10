import { AppError } from "@/shared/errors";

import { changePassword, setup, setupStatus, signIn, signOut } from "../auth/accounts";
import { clearedSessionCookie, isHttps, readSessionToken, sessionCookie } from "../auth/cookies";

import type { ApiDeps, Handler } from "./api";
import { noContent, object, ok } from "./result";
import type { Route } from "./router";

/**
 * First-run setup, signing in and out, and changing the password (HLD 9, LLD-backend 4.2, 5.1, 5.4;
 * TEST-PLAN S58-03 to S58-07). Setup and signing in are public; everything else in the API needs
 * the session these set.
 */

const TEN_MINUTES_MS = 10 * 60_000;
/** Each address may try this many times the per-email allowance, across all emails. */
const ADDRESS_FACTOR = 5;

/**
 * Where the request came from: the nearest address a trusted proxy added, or else whatever the
 * request says (Next.js fills it in only when the request did not), which a client can choose.
 */
function clientAddress(request: Request, trustProxy: boolean): string {
  const hops = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);
  return (trustProxy ? hops.at(-1) : hops[0]) ?? "unknown";
}

/**
 * Against guessing passwords (LLD-backend 5.4): tries per email, and per address too behind a
 * trusted proxy, plus a larger allowance per address across all emails. Without a trusted proxy
 * the address can be made up, so the per-email count does not depend on it.
 */
export function limitSignIn(request: Request, deps: ApiDeps, email: unknown) {
  const perTenMinutes = deps.rateLimits?.signInPerTenMinutes ?? 0;
  if (!deps.rateLimiter || perTenMinutes === 0) return;
  const address = clientAddress(request, deps.trustProxy);
  const who = typeof email === "string" ? email.trim().toLowerCase() : "";
  const keys = [
    // Without an email (asking what an invite link is for) only the address counts.
    ...(who
      ? [{ key: `sign-in:${deps.trustProxy ? address : "*"}:${who}`, limit: perTenMinutes }]
      : []),
    { key: `sign-in-address:${address}`, limit: perTenMinutes * ADDRESS_FACTOR },
  ];
  for (const { key, limit } of keys) {
    const result = deps.rateLimiter.take(key, { limit, perMs: TEN_MINUTES_MS });
    if (!result.allowed) {
      throw new AppError("rate_limited", "Too many tries", [], result.retryAfterSeconds);
    }
  }
}

const emailOf = (body: unknown) => object<{ email?: unknown }>(body).email;

export const authRoutes: Route<Handler>[] = [
  {
    method: "GET",
    pattern: "/setup/status",
    isPublic: true,
    handler: async (_input, deps) => ok(await setupStatus(deps.pool)),
  },
  {
    method: "POST",
    pattern: "/setup",
    isPublic: true,
    handler: async ({ request, body }, deps) => {
      limitSignIn(request, deps, emailOf(body));
      const done = await setup(deps.pool, object(body), {
        now: deps.now,
        newId: deps.newId,
        configuredToken: deps.setupToken,
      });
      return {
        status: 201,
        body: { userId: done.userId, workspaceId: done.workspaceId },
        cookies: [sessionCookie(done.token, isHttps(request, deps.trustProxy))],
      };
    },
  },
  {
    method: "POST",
    pattern: "/auth/sign-in",
    isPublic: true,
    handler: async ({ request, body }, deps) => {
      limitSignIn(request, deps, emailOf(body));
      const token = await signIn(deps.pool, object(body), { now: deps.now });
      return { status: 204, cookies: [sessionCookie(token, isHttps(request, deps.trustProxy))] };
    },
  },
  {
    // Public, so a browser whose session already ended can still clear its cookie.
    method: "POST",
    pattern: "/auth/sign-out",
    isPublic: true,
    handler: async ({ request }, deps) => {
      const token = readSessionToken(request);
      if (token) await signOut(deps.pool, token);
      return { status: 204, cookies: [clearedSessionCookie(isHttps(request, deps.trustProxy))] };
    },
  },
  {
    method: "PUT",
    pattern: "/me/password",
    handler: async ({ request, caller, body }, deps) => {
      const token = readSessionToken(request);
      if (!token || !caller.actorId) throw new AppError("unauthenticated", "Not signed in");
      await changePassword(deps.pool, caller.actorId, token, object(body), { now: deps.now });
      return noContent;
    },
  },
];
