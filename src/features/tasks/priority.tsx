import {
  CellSignalHighIcon,
  CellSignalLowIcon,
  CellSignalMediumIcon,
  MinusIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";

import { cn } from "@/lib/cn";
import type { MessageKey } from "@/lib/i18n";
import type { Priority } from "@/shared/schemas/task";

/** Signal bars in the secondary text colour; only urgent is coloured (DESIGN.md 3.6). */
const PRIORITY_DISPLAY = {
  0: { Icon: MinusIcon, name: "priority.none", className: "text-fg-muted" },
  1: { Icon: CellSignalLowIcon, name: "priority.low", className: "text-fg-secondary" },
  2: { Icon: CellSignalMediumIcon, name: "priority.medium", className: "text-fg-secondary" },
  3: { Icon: CellSignalHighIcon, name: "priority.high", className: "text-fg-secondary" },
  4: { Icon: WarningCircleIcon, name: "priority.urgent", className: "text-danger" },
} as const satisfies Record<Priority, { name: MessageKey; className: string; Icon: unknown }>;

export function priorityName(priority: number): MessageKey {
  return PRIORITY_DISPLAY[priority as Priority]?.name ?? "priority.none";
}

export function PriorityIcon({ priority, className }: { priority: number; className?: string }) {
  const { Icon, className: color } = PRIORITY_DISPLAY[priority as Priority] ?? PRIORITY_DISPLAY[0];
  return <Icon aria-hidden className={cn("size-4 shrink-0", color, className)} />;
}
