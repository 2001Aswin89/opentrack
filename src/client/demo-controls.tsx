"use client";

import { createContext, useContext } from "react";

/**
 * Actions that exist only in the static demo, such as resetting the browser's data
 * (LLD-frontend 4.8). The demo provides them; the real app does not, so screens show these
 * controls only when the context has a value.
 */
export type DemoControls = {
  /** Replaces everything in this browser with the sample projects. */
  resetData(): Promise<void>;
};

const DemoControlsContext = createContext<DemoControls | null>(null);

export const DemoControlsProvider = DemoControlsContext.Provider;

export function useDemoControls(): DemoControls | null {
  return useContext(DemoControlsContext);
}
