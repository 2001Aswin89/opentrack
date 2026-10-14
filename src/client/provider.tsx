"use client";

import { createContext, useContext } from "react";

import type { Repositories } from "./repositories";

const RepositoryContext = createContext<Repositories | null>(null);

/** Supplies the data source (local or HTTP) chosen by the composition root. */
export const RepositoryProvider = RepositoryContext.Provider;

export function useRepositories(): Repositories {
  const repositories = useContext(RepositoryContext);
  if (!repositories) throw new Error("useRepositories must be used inside a RepositoryProvider");
  return repositories;
}
