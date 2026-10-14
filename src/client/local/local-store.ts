import type { Project } from "@/shared/schemas/project";

/**
 * Browser storage for the demo (docs/LLD-frontend.md 3.2): data lives in memory and is written
 * to storage at the end of the current task, so several changes made by one action cost one
 * write, and storage is up to date before the user can open another tab.
 */

export const DEMO_STORAGE_KEY = "opentrack.demo.v1";
export const DEMO_SCHEMA_VERSION = 1;

export type DemoData = {
  schemaVersion: typeof DEMO_SCHEMA_VERSION;
  projects: Project[];
};

/** The subset of the Web Storage API the store needs (window.localStorage satisfies it). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type LocalStoreOptions = {
  storage: KeyValueStorage | null;
  /** "immediate" for tests; "batched" (end of the current task) in the browser. */
  writes?: "immediate" | "batched";
};

function emptyData(): DemoData {
  return { schemaVersion: DEMO_SCHEMA_VERSION, projects: [] };
}

function load(storage: KeyValueStorage | null): DemoData {
  if (!storage) return emptyData();
  try {
    const raw = storage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw) as Partial<DemoData>;
    if (parsed.schemaVersion !== DEMO_SCHEMA_VERSION || !Array.isArray(parsed.projects)) {
      return emptyData();
    }
    return { schemaVersion: DEMO_SCHEMA_VERSION, projects: parsed.projects };
  } catch {
    return emptyData();
  }
}

export class LocalStore {
  private data: DemoData;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: LocalStoreOptions) {
    this.data = load(options.storage);
  }

  read(): DemoData {
    return this.data;
  }

  /** Re-reads storage, for example after another tab changed it. */
  reload(): void {
    if (this.timer) return; // a local write is pending; it will overwrite storage anyway
    this.data = load(this.options.storage);
  }

  update(change: (data: DemoData) => DemoData): void {
    this.data = change(this.data);
    if (this.options.writes === "immediate") this.flush();
    else this.scheduleFlush();
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      this.options.storage?.setItem(DEMO_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or blocked (private mode): the demo keeps working in memory.
    }
  }

  private scheduleFlush(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 0);
  }
}
