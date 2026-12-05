"use client";

import { createContext, useContext } from "react";

import { can, type Action } from "@/shared/domain/permissions";
import type { Role } from "@/shared/schemas/member";

/**
 * The signed-in person (LLD-frontend 5.3). The static demo provides a fixed local user; the real
 * app provides the session from the server.
 */
export type Me = {
  id: string;
  name: string;
  workspaceName: string;
  /** Their role in the workspace (S61-01); the demo's one person, and tests, are the owner. */
  role?: Role;
};

const SessionContext = createContext<Me | null>(null);

export const SessionProvider = SessionContext.Provider;

export function useMe(): Me {
  const me = useContext(SessionContext);
  if (!me) throw new Error("useMe must be used inside a SessionProvider");
  return me;
}

/** Whether the signed-in person may do something, by the permission table (S61-09). */
export function useCan(action: Action): boolean {
  return can(useMe().role ?? "owner", action);
}
