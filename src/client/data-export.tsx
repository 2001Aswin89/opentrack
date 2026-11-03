"use client";

import { createContext, useContext } from "react";

/**
 * Where the workspace export downloads from (LLD-backend 4.8). The app on the server provides it;
 * the demo keeps its data in the browser and has no export, so screens offer the download only
 * when the context has a value.
 */
export type DataExport = { url: string };

const DataExportContext = createContext<DataExport | null>(null);

export const DataExportProvider = DataExportContext.Provider;

export function useDataExport(): DataExport | null {
  return useContext(DataExportContext);
}
