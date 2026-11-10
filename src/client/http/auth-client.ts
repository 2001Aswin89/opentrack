import { AppError } from "@/shared/errors";
import type {
  ChangePasswordInput,
  SetupInput,
  SetupStatus,
  SignInInput,
} from "@/shared/schemas/auth";

import type { Role } from "@/shared/schemas/member";

import { toError } from "./http-repositories";

/**
 * Setup, signing in and out, and the account, over the server's API (TEST-PLAN S58-09, S58-10).
 * The session itself is the HttpOnly cookie the server sets; this code never sees it.
 */

export type MeResponse = {
  user: { id: string; name: string; email: string | null };
  workspace: { name: string };
  role: Role;
};

export function createAuthClient(baseUrl: string, fetcher: typeof fetch = (...a) => fetch(...a)) {
  const base = baseUrl.replace(/\/$/, "");

  async function call(method: string, path: string, body?: unknown): Promise<Response> {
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
    return response;
  }

  return {
    /** Who is signed in, or null when nobody is. */
    me: async (): Promise<MeResponse | null> => {
      try {
        return (await (await call("GET", "/me")).json()) as MeResponse;
      } catch (error) {
        if (error instanceof AppError && error.code === "unauthenticated") return null;
        throw error;
      }
    },
    setupStatus: async (): Promise<SetupStatus> =>
      (await (await call("GET", "/setup/status")).json()) as SetupStatus,
    setup: async (input: SetupInput): Promise<void> => {
      await call("POST", "/setup", input);
    },
    signIn: async (input: SignInInput): Promise<void> => {
      await call("POST", "/auth/sign-in", input);
    },
    signOut: async (): Promise<void> => {
      await call("POST", "/auth/sign-out");
    },
    changePassword: async (input: ChangePasswordInput): Promise<void> => {
      await call("PUT", "/me/password", input);
    },
  };
}

export type AuthClient = ReturnType<typeof createAuthClient>;
