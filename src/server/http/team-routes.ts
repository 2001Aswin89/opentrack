import { isHttps, sessionCookie } from "../auth/cookies";
import {
  acceptInvitation,
  createInvitation,
  invitationStatus,
  listInvitations,
  revokeInvitation,
} from "../auth/invitations";
import { changeMemberRole, listMembers, removeMember } from "../services/member.service";

import type { Handler } from "./api";
import { limitSignIn } from "./auth-routes";
import { noContent, object, ok, page } from "./result";
import type { Route } from "./router";

/**
 * Members and invite links (LLD-backend 4.9; TEST-PLAN S61-02 to S61-05). Who may call the signed-in
 * ones is in the permission table (route-permissions.ts); looking at a link and joining with it
 * are public, and limited per address like signing in.
 */

/** Seven days, unless the composition root passes `INVITE_TTL_HOURS`. */
const DEFAULT_INVITE_TTL_HOURS = 168;

/** Where the person with the link joins, on this server. */
const joinPath = (token: string) => `/invite/${token}`;

const emailOf = (body: unknown) => object<{ email?: unknown }>(body).email;

export const teamRoutes: Route<Handler>[] = [
  {
    method: "GET",
    pattern: "/members",
    handler: async ({ ctx }) => page(await listMembers(ctx)),
  },
  {
    method: "PATCH",
    pattern: "/members/:userId",
    handler: async ({ ctx, params, body }) =>
      ok(await changeMemberRole(ctx, params.userId ?? "", object(body))),
  },
  {
    method: "DELETE",
    pattern: "/members/:userId",
    handler: async ({ ctx, params }) => {
      await removeMember(ctx, params.userId ?? "");
      return noContent;
    },
  },
  {
    method: "GET",
    pattern: "/invitations",
    handler: async ({ ctx }) => page(await listInvitations(ctx)),
  },
  {
    method: "POST",
    pattern: "/invitations",
    handler: async ({ ctx, body }, deps) => {
      const made = await createInvitation(
        ctx,
        object(body),
        deps.inviteTtlHours ?? DEFAULT_INVITE_TTL_HOURS,
      );
      // The link is given once; only its hash is kept.
      return ok({ invitation: made.invitation, path: joinPath(made.token) }, 201);
    },
  },
  {
    method: "DELETE",
    pattern: "/invitations/:id",
    handler: async ({ ctx, params }) => {
      await revokeInvitation(ctx, params.id ?? "");
      return noContent;
    },
  },
  {
    method: "GET",
    pattern: "/invite/:token/status",
    isPublic: true,
    handler: async ({ request, params }, deps) => {
      limitSignIn(request, deps, "");
      return ok(await invitationStatus(deps.pool, params.token ?? "", { now: deps.now }));
    },
  },
  {
    method: "POST",
    pattern: "/invite/:token/accept",
    isPublic: true,
    handler: async ({ request, params, body }, deps) => {
      limitSignIn(request, deps, emailOf(body));
      const joined = await acceptInvitation(deps.pool, params.token ?? "", object(body), {
        now: deps.now,
        newId: deps.newId,
      });
      return {
        status: 201,
        body: { userId: joined.userId, workspaceId: joined.workspaceId },
        cookies: [sessionCookie(joined.token, isHttps(request, deps.trustProxy))],
      };
    },
  },
];
