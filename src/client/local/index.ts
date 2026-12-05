import { t, type MessageKey } from "@/lib/i18n";
import { localIsoDate } from "@/shared/dates";
import { newId as defaultNewId, type IdGenerator } from "@/shared/ids";

import type { Repositories } from "../repositories";

import { createLocalCommands } from "./local-commands";
import { DEMO_USER_ID, upgradeDemoData } from "./local-data";
import { createRepositoriesFromCommands } from "./local-repositories";
import { LocalStore, type KeyValueStorage } from "./local-store";
import { SAMPLE_DATA } from "./sample-data";
import { seedSampleData } from "./seed";

export type LocalRepositoriesOptions = {
  storage: KeyValueStorage | null;
  writes?: "immediate" | "batched";
  clock?: () => Date;
  newId?: IdGenerator;
  translate?: (key: MessageKey) => string;
  currentUserId?: string;
  /** "sample" adds sample projects when storage holds no usable data. */
  seed?: "sample" | "none";
};

/** Composition root for the in-browser data source (demo mode and UI tests). */
export function createLocalRepositories(options: LocalRepositoriesOptions): {
  repositories: Repositories;
  store: LocalStore;
} {
  const clock = options.clock ?? (() => new Date());
  const newId = options.newId ?? defaultNewId;
  const translate = options.translate ?? t;
  const currentUserId = options.currentUserId ?? DEMO_USER_ID;

  const store = new LocalStore({
    storage: options.storage,
    writes: options.writes,
    upgrade: (raw) => upgradeDemoData(raw, { newId, translate }),
  });
  const commands = createLocalCommands({ store, clock, newId, translate, currentUserId });

  if (store.startedEmpty && options.seed === "sample") {
    seedSampleData(commands, SAMPLE_DATA, { today: localIsoDate(clock()), currentUserId });
    // Write now, so another tab or a second instance finds the same sample data.
    store.flush();
  }

  return { store, repositories: createRepositoriesFromCommands(commands) };
}
