"use client";

import { useState } from "react";

/**
 * Edits layered over saved values. Fields you have not touched follow the saved data (so a change
 * from another tab shows up), fields you have edited keep your text, and the version your first
 * edit was based on is kept, so saving can detect that someone else changed it meanwhile.
 */
export function useDraft<T extends Record<string, unknown>>(saved: T, savedVersion: number) {
  const [edits, setEdits] = useState<Partial<T>>({});
  const [baseVersion, setBaseVersion] = useState<number | null>(null);

  return {
    values: { ...saved, ...edits } as T,
    dirty: Object.keys(edits).length > 0,
    /** The version to send with a save: the one the edits started from. */
    baseVersion: baseVersion ?? savedVersion,
    set<K extends keyof T>(key: K, value: T[K]) {
      setEdits((current) => ({ ...current, [key]: value }));
      setBaseVersion((current) => current ?? savedVersion);
    },
    /** After a save, or to drop the edits and show the saved values. */
    reset() {
      setEdits({});
      setBaseVersion(null);
    },
  };
}
