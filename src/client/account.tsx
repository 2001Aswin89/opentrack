"use client";

import { createContext, useContext } from "react";

import type { ChangePasswordInput } from "@/shared/schemas/auth";

/**
 * What the signed-in person can do with their account (TEST-PLAN S58-09, S58-10). The app on the
 * server provides it; the demo has no accounts, so screens show these controls only when the
 * context has a value.
 */
export type Account = {
  email: string | null;
  signOut: () => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
};

const AccountContext = createContext<Account | null>(null);

export const AccountProvider = AccountContext.Provider;

export function useAccount(): Account | null {
  return useContext(AccountContext);
}
