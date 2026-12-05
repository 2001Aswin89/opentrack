import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

import mark from "./mark.json";

/**
 * The Plotstead mark (DESIGN.md 13): an open ring, the track, with a dot in its opening. The ring
 * takes the text colour and the dot the accent, so it follows the theme; `mono` draws both in the
 * text colour. The same geometry (mark.json) produces the favicon and app icons
 * (scripts/build-brand.mjs).
 */
export function LogoMark({ className, mono = false }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox={mark.viewBox} aria-hidden focusable="false" className={cn("shrink-0", className)}>
      <path
        d={mark.ring.d}
        fill="none"
        stroke="currentColor"
        strokeWidth={mark.ring.strokeWidth}
        strokeLinecap="round"
      />
      <circle
        cx={mark.dot.cx}
        cy={mark.dot.cy}
        r={mark.dot.r}
        className={mono ? "fill-current" : "fill-accent"}
      />
    </svg>
  );
}

/** Mark and wordmark (Geist Sans 600). The wordmark is the product name from the catalog. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-fg", className)}>
      <LogoMark className="size-[1.4em]" />
      <span className="font-semibold tracking-tight" translate="no">
        {t("app.name")}
      </span>
    </span>
  );
}
