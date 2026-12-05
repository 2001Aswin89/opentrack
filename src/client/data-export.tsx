"use client";

import { createContext, useContext } from "react";

/**
 * How the workspace export is downloaded (LLD-backend 4.8). The app on the server streams it from
 * a link; the demo builds the same document from the browser's data (TEST-PLAN S45-03). Screens
 * offer the download only when the context has a value.
 */
export type DataExport =
  | { kind: "link"; url: string }
  | {
      kind: "file";
      /** The export, made when asked for. */
      create: () => Blob;
      fileName: () => string;
    };

const DataExportContext = createContext<DataExport | null>(null);

export const DataExportProvider = DataExportContext.Provider;

export function useDataExport(): DataExport | null {
  return useContext(DataExportContext);
}
