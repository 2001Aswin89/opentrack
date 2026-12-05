"use client";

import { createContext, useContext } from "react";

import type { TeamClient } from "./http/team-client";

/**
 * Members and invite links (TEST-PLAN S61-08 to S61-10): the app on the server provides them; the
 * demo has one person, so screens show these controls only when the context has a value.
 */
const TeamContext = createContext<TeamClient | null>(null);

export const TeamProvider = TeamContext.Provider;

export function useTeam(): TeamClient | null {
  return useContext(TeamContext);
}
