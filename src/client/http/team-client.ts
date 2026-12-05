import { AppError } from "@/shared/errors";
import type {
  AcceptInvitationInput,
  AssignableRole,
  Invitation,
  InvitationStatus,
  Member,
} from "@/shared/schemas/member";

import { toError } from "./http-repositories";

/**
 * Members and invite links over the server's API (TEST-PLAN S61-08, S61-09). The demo has one
 * person and no links, so only the app on the server has this.
 */
export function createTeamClient(baseUrl: string, fetcher: typeof fetch = (...a) => fetch(...a)) {
  const base = baseUrl.replace(/\/$/, "");

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetcher(`${base}${path}`, {
        method,
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new AppError("internal_error", "The server could not be reached");
    }
    if (!response.ok) throw await toError(response);
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
  const at = encodeURIComponent;

  return {
    invitations: async (): Promise<Invitation[]> =>
      (await call<{ data: Invitation[] }>("GET", "/invitations")).data,
    /** A new link's path on this server (`/invite/<token>`), given only now. */
    invite: (role: AssignableRole) =>
      call<{ invitation: Invitation; path: string }>("POST", "/invitations", { role }),
    revoke: (id: string) => call<void>("DELETE", `/invitations/${at(id)}`),
    changeRole: (userId: string, role: AssignableRole) =>
      call<Member>("PATCH", `/members/${at(userId)}`, { role }),
    remove: (userId: string) => call<void>("DELETE", `/members/${at(userId)}`),
    linkStatus: (token: string) => call<InvitationStatus>("GET", `/invite/${at(token)}/status`),
    join: (token: string, input: AcceptInvitationInput) =>
      call<{ userId: string }>("POST", `/invite/${at(token)}/accept`, input),
  };
}

export type TeamClient = ReturnType<typeof createTeamClient>;
