"use client";

import { WarningCircleIcon } from "@phosphor-icons/react";

import { errorMessageKey } from "@/client/errors";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

import { Button } from "./button";

/**
 * Loading failed: say so and offer Try again (LLD-frontend 12). Used by every screen and panel
 * that loads data, so failures look and behave the same everywhere.
 */
export function LoadError({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn("flex flex-wrap items-center gap-3 text-sm text-danger", className)}
    >
      <WarningCircleIcon aria-hidden className="size-4 shrink-0" />
      <span>{t(errorMessageKey(error))}</span>
      <Button variant="secondary" size="compact" onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </div>
  );
}
