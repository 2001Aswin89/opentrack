"use client";

import { createContext, useContext } from "react";

/**
 * The signed-in person (LLD-frontend 5.3). The static demo provides a fixed local user; the real
 * app provides the session from the server.
 */
export type Me = { id: string; name: string; workspaceName: string };

const SessionContext = createContext<Me | null>(null);

export const SessionProvider = SessionContext.Provider;

export function useMe(): Me {
  const me = useContext(SessionContext);
  if (!me) throw new Error("useMe must be used inside a SessionProvider");
  return me;
}
