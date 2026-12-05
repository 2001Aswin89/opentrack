import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type EmptyStateProps = {
  icon: ReactNode;
  heading: ReactNode;
  body: ReactNode;
  actions?: ReactNode;
  /** "page" for first-run screens (larger heading); "section" inside a page. */
  size?: "page" | "section";
  className?: string;
};

/** What this space is for and one way to fill it; no custom illustrations (DESIGN.md 9). */
export function EmptyState({
  icon,
  heading,
  body,
  actions,
  size = "section",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-2 rounded-card border border-dashed border-border p-6",
        className,
      )}
    >
      <span aria-hidden className="text-fg-muted [&_svg]:size-5">
        {icon}
      </span>
      <p className={cn("font-semibold text-fg", size === "page" ? "text-2xl" : "text-lg")}>
        {heading}
      </p>
      <p className="max-w-(--width-reading) text-sm text-fg-secondary">{body}</p>
      {actions ? <div className="mt-2 flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
