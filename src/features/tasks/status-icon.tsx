import { CheckCircleIcon, CircleHalfIcon, CircleIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/cn";
import type { StatusCategory } from "@/shared/schemas/status";

/** Custom statuses inherit their category's icon and colour (DESIGN.md 3.6). */
const STATUS_ICONS = {
  todo: { Icon: CircleIcon, weight: "regular", className: "text-fg-muted" },
  active: { Icon: CircleHalfIcon, weight: "fill", className: "text-warning" },
  done: { Icon: CheckCircleIcon, weight: "fill", className: "text-success" },
} as const;

export function StatusIcon({
  category,
  className,
}: {
  category: StatusCategory;
  className?: string;
}) {
  const { Icon, weight, className: color } = STATUS_ICONS[category];
  return <Icon aria-hidden weight={weight} className={cn("size-4 shrink-0", color, className)} />;
}
