"use client";

import { useEffect } from "react";

import { t } from "@/lib/i18n";

/**
 * Names the browser tab after the page, most specific part first (QA round 1, S20-06), e.g.
 * "MBW-1 Design the home page · Malabar Bakes website · OpenTrack demo". Empty parts are skipped.
 *
 * Next.js can write the page's metadata title after the page has rendered, so the title is put
 * back whenever something else changes it while this page shows.
 */
export function useDocumentTitle(parts: readonly (string | null | undefined)[]) {
  const page = parts.filter(Boolean).join(t("app.titleSeparator"));
  useEffect(() => {
    if (!page) return;
    const wanted = t("app.documentTitle", { page });
    const apply = () => {
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [page]);
}
