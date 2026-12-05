import { CalendarBlankIcon, CalendarXIcon, ClockIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/cn";
import { formatCalendarDate } from "@/lib/format";
import { t, type MessageKey } from "@/lib/i18n";

import { dueState, type DueState } from "./due-state";

const DISPLAY: Record<
  DueState,
  { Icon: typeof CalendarBlankIcon; color: string; text: MessageKey }
> = {
  overdue: { Icon: CalendarXIcon, color: "text-danger", text: "task.overdue" },
  soon: { Icon: ClockIcon, color: "text-warning", text: "task.dueSoon" },
  later: { Icon: CalendarBlankIcon, color: "text-fg-secondary", text: "task.due" },
};

/**
 * A due date (DESIGN.md 3.2, LLD-frontend 4.4): red when overdue, amber when due within two days,
 * from the viewer's local date. The icon and the spoken text carry the meaning too, not just colour.
 */
export function DueDate({
  date,
  today,
  done,
  className,
}: {
  date: string;
  today: string;
  done: boolean;
  className?: string;
}) {
  const { Icon, color, text } = DISPLAY[dueState(date, today, done)];
  const formatted = formatCalendarDate(date, today);
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", color, className)}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">{t(text, { date: formatted })}</span>
      <span aria-hidden>{formatted}</span>
    </span>
  );
}
