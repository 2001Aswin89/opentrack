/**
 * A small preference kept in localStorage and shared across tabs, read through
 * useSyncExternalStore (theme, sidebar). When storage is blocked the value lives in memory until
 * the page closes. The server snapshot is the fallback, so hydration never mismatches.
 */
export type StoredValue<T> = {
  subscribe(listener: () => void): () => void;
  get(): T;
  getServer(): T;
  set(value: T): void;
};

export function createStoredValue<T extends string>(
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): StoredValue<T> {
  const listeners = new Set<() => void>();
  let memory: T = fallback;

  return {
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (event: StorageEvent) => {
        if (event.key === key) listener();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    get() {
      try {
        const stored = window.localStorage.getItem(key);
        return isValid(stored) ? stored : fallback;
      } catch {
        return memory;
      }
    },
    getServer: () => fallback,
    set(value) {
      memory = value;
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Storage blocked: `memory` carries the value.
      }
      for (const listener of listeners) listener();
    },
  };
}
