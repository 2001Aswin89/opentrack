import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Loading placeholder shaped like the content it stands in for (DESIGN.md 9). Hidden from screen
 * readers; the surrounding region announces loading instead (see LoadingRegion).
 */
export function Skeleton({ className }: { className?: string }) {
  // A span, so placeholders are valid inside text such as breadcrumbs.
  return <span aria-hidden className={cn("block skeleton-shimmer rounded-chip", className)} />;
}

/** Wraps skeletons with an accessible busy state and a hidden loading label. */
export function LoadingRegion({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
