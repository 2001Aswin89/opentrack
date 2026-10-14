import { CalendarBlankIcon, CalendarXIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/cn";
import { formatCalendarDate } from "@/lib/format";
import { t } from "@/lib/i18n";

/** A due date; overdue (past and not done) is shown in the danger colour (DESIGN.md 3.2). */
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
  const overdue = !done && date < today;
  const formatted = formatCalendarDate(date, today);
  const Icon = overdue ? CalendarXIcon : CalendarBlankIcon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        overdue ? "text-danger" : "text-fg-secondary",
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">
        {t(overdue ? "task.overdue" : "task.due", { date: formatted })}
      </span>
      <span aria-hidden>{formatted}</span>
    </span>
  );
}
