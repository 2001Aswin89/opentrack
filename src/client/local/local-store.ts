import { emptyDemoData, type DemoData } from "./local-data";

/**
 * Browser storage for the demo (docs/LLD-frontend.md 3.2): data lives in memory and is written
 * to storage at the end of the current task, so several changes made by one action cost one
 * write, and storage is up to date before the user can open another tab.
 */

export const DEMO_STORAGE_KEY = "plotstead.demo.v1";

/** The subset of the Web Storage API the store needs (window.localStorage satisfies it). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type LocalStoreOptions = {
  storage: KeyValueStorage | null;
  /** "immediate" for tests; "batched" (end of the current task) in the browser. */
  writes?: "immediate" | "batched";
  /** Upgrades stored data from older schema versions; null when unreadable. */
  upgrade?: (raw: unknown) => DemoData | null;
  /** Told when a save fails (storage full or blocked), so the demo can say it is not saving. */
  onSaveFailed?: () => void;
};

export class LocalStore {
  private data: DemoData;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** True when nothing usable was in storage, so the caller may add sample data. */
  readonly startedEmpty: boolean;

  constructor(private readonly options: LocalStoreOptions) {
    const loaded = this.load();
    this.data = loaded?.data ?? emptyDemoData();
    this.startedEmpty = loaded === null;
    // Save upgraded data at once, so ids created by the upgrade stay the same on every load.
    if (loaded?.upgraded) this.flush();
  }

  read(): DemoData {
    return this.data;
  }

  /** Re-reads storage, for example after another tab changed it. */
  reload(): void {
    if (this.timer) return; // a local write is pending; it will overwrite storage anyway
    this.data = this.load()?.data ?? emptyDemoData();
  }

  /** Replaces everything, for "Reset demo data". */
  replace(data: DemoData): void {
    this.data = data;
    this.scheduleFlush();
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
      // Storage full or blocked (private mode): the demo keeps working in memory, and says so.
      this.options.onSaveFailed?.();
    }
  }

  private load(): { data: DemoData; upgraded: boolean } | null {
    const { storage, upgrade } = this.options;
    if (!storage) return null;
    try {
      const raw = storage.getItem(DEMO_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!upgrade) return { data: parsed as DemoData, upgraded: false };
      const data = upgrade(parsed);
      return data ? { data, upgraded: data !== parsed } : null;
    } catch {
      return null;
    }
  }

  private scheduleFlush(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 0);
  }
}
