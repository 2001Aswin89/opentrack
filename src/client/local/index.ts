import { newId as defaultNewId, type IdGenerator } from "@/shared/ids";

import type { Repositories } from "../repositories";

import { createLocalProjectRepository } from "./local-project-repository";
import { LocalStore, type KeyValueStorage } from "./local-store";

export type LocalRepositoriesOptions = {
  storage: KeyValueStorage | null;
  writes?: "immediate" | "batched";
  clock?: () => Date;
  newId?: IdGenerator;
};

/** Composition root for the in-browser data source (demo mode and UI tests). */
export function createLocalRepositories(options: LocalRepositoriesOptions): {
  repositories: Repositories;
  store: LocalStore;
} {
  const store = new LocalStore({ storage: options.storage, writes: options.writes });
  const deps = {
    store,
    clock: options.clock ?? (() => new Date()),
    newId: options.newId ?? defaultNewId,
  };
  return {
    store,
    repositories: {
      projects: createLocalProjectRepository(deps),
    },
  };
}
