import { formatCalendarDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Activity } from "@/shared/schemas/activity";

import { priorityName } from "../priority";
import { repeatName } from "../repeat";

/**
 * Sentences for a task's history (LLD-frontend 4.5). Names were saved with each entry, so history
 * stays readable after a status or label is renamed. Description text is never shown, only that
 * it changed.
 */

type Context = { meId: string; today: string };

const asText = (value: unknown) => (typeof value === "string" ? value : "");

function dateText(value: unknown, today: string): string {
  return typeof value === "string" ? formatCalendarDate(value, today) : t("history.noDate");
}

function labelsText(value: unknown): string {
  return Array.isArray(value) && value.length > 0 ? value.join(", ") : t("history.noLabels");
}

function changeLine(field: string, from: unknown, to: unknown, ctx: Context): string | null {
  switch (field) {
    case "title":
      return t("history.title", { to: asText(to) });
    case "description":
      return t("history.description");
    case "priority":
      return t("history.priority", {
        from: t(priorityName(Number(from))),
        to: t(priorityName(Number(to))),
      });
    case "dueDate":
      return t("history.dueDate", {
        from: dateText(from, ctx.today),
        to: dateText(to, ctx.today),
      });
    case "assigneeId":
      return t(
        to === null
          ? "history.unassigned"
          : to === ctx.meId
            ? "history.assignedToMe"
            : "history.assigned",
      );
    case "labels":
      return t("history.labels", { to: labelsText(to) });
    case "repeat":
      return typeof to === "string"
        ? t("history.repeat", { to: t(repeatName(to)) })
        : t("history.repeatOff");
    default:
      return null;
  }
}

/** One or more lines per entry (an update can change several fields at once). */
export function activityLines(entry: Activity, ctx: Context): string[] {
  const { payload } = entry;
  switch (payload.type) {
    case "task.created":
      return [t("history.created")];
    case "task.deleted":
      return [t("history.deleted")];
    case "task.restored":
      return [t("history.restored")];
    case "task.repeated":
      return [
        t("history.repeated", {
          key: payload.next.key,
          date: formatCalendarDate(payload.next.dueDate, ctx.today),
        }),
      ];
    case "task.moved": {
      const names = { from: payload.fromStatus.name, to: payload.toStatus.name };
      return [
        t(
          payload.reason === "status_deleted" ? "history.movedStatusDeleted" : "history.moved",
          names,
        ),
      ];
    }
    case "task.updated":
      return Object.entries(payload.changes).flatMap(([field, change]) => {
        const line = changeLine(field, change.from, change.to, ctx);
        return line ? [line] : [];
      });
  }
}
