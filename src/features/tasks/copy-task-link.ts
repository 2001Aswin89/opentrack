"use client";

import { useToast } from "@/components/ui/toast";
import { useNavigation } from "@/lib/nav/context";
import type { Route, SearchInit } from "@/lib/nav/routes";
import { t } from "@/lib/i18n";

/**
 * Copies a working link to a task (TEST-PLAN S20-12, S49-01): the address the navigation adapter
 * gives for the route, so it carries the site's base path and the demo's `#`, and says whether the
 * copy worked. The board card's menu and the task drawer both use it.
 */
export function useCopyTaskLink() {
  const navigation = useNavigation();
  const { toast } = useToast();
  return async (taskKey: string, to: Route, search: SearchInit) => {
    const url = new URL(navigation.href(to, search), window.location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: t("board.linkCopied", { key: taskKey }) });
    } catch {
      toast({ title: t("board.linkNotCopied"), tone: "danger" });
    }
  };
}
