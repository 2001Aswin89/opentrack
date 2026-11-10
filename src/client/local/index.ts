import { t, type MessageKey } from "@/lib/i18n";
import { localIsoDate } from "@/shared/dates";
import { newId as defaultNewId, type IdGenerator } from "@/shared/ids";

import type { Repositories } from "../repositories";

import { createLocalCommands } from "./commands";
import { DEMO_USER_ID, emptyDemoData, upgradeDemoData } from "./local-data";
import { createRepositoriesFromCommands } from "./local-repositories";
import { LocalStore, type KeyValueStorage } from "./local-store";
import { largeSampleData } from "./large-sample";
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
  /** "large": a big project in memory only (storage is ignored), for checking scale. */
  seed?: "sample" | "large" | "none";
  /** Told when saving to storage fails (S47-01). */
  onSaveFailed?: () => void;
};

/** Composition root for the in-browser data source (demo mode and UI tests). */
export function createLocalRepositories(options: LocalRepositoriesOptions): {
  repositories: Repositories;
  store: LocalStore;
  /** Replaces all data with the sample projects (or nothing), and saves at once. */
  reset: () => void;
} {
  const clock = options.clock ?? (() => new Date());
  const newId = options.newId ?? defaultNewId;
  const translate = options.translate ?? t;
  const currentUserId = options.currentUserId ?? DEMO_USER_ID;

  const large = options.seed === "large";
  const store = new LocalStore({
    // The large sample is never saved, so it cannot replace someone's demo data.
    storage: large ? null : options.storage,
    writes: options.writes,
    upgrade: (raw) => upgradeDemoData(raw, { newId, translate }),
    onSaveFailed: options.onSaveFailed,
  });
  const commands = createLocalCommands({ store, clock, newId, translate, currentUserId });

  const seed = () => {
    if (options.seed === "sample") {
      seedSampleData(commands, SAMPLE_DATA, { today: localIsoDate(clock()), currentUserId });
    }
    // Write now, so another tab or a second instance finds the same data.
    store.flush();
  };
  if (store.startedEmpty && options.seed === "sample") seed();
  if (large) store.replace(largeSampleData({ clock, newId, translate }));

  const reset = () => {
    store.replace(emptyDemoData());
    seed();
  };

  return { store, reset, repositories: createRepositoriesFromCommands(commands, currentUserId) };
}
