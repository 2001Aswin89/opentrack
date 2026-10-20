import { addDays } from "@/shared/dates";

/** Due within this many days (and not overdue) shows as "soon" (LLD-frontend 4.4). */
export const DUE_SOON_DAYS = 2;

export type DueState = "overdue" | "soon" | "later";

/**
 * How urgent a due date looks, from the viewer's local date: red when overdue, amber when due
 * within two days, plain otherwise. Done tasks are never overdue or soon.
 */
export function dueState(date: string, today: string, done: boolean): DueState {
  if (done) return "later";
  if (date < today) return "overdue";
  if (date <= addDays(today, DUE_SOON_DAYS)) return "soon";
  return "later";
}
