import { addDays } from "../dates";

/**
 * Repeating tasks (TEST-PLAN S53): how often a task comes back, and when the next one is due.
 * Completing a repeating task adds the next one; both stores use these rules.
 */
export const REPEATS = ["daily", "weekly", "monthly", "yearly"] as const;
export type Repeat = (typeof REPEATS)[number];

const pad = (value: number) => String(value).padStart(2, "0");
const lastDayOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The same day `months` later, or the month's last day when it is shorter (31 Jan → 28 Feb). */
function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split("-").map(Number) as [number, number, number];
  const total = month - 1 + months;
  const nextYear = year + Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  const nextDay = Math.min(day, lastDayOf(nextYear, nextMonth));
  return `${nextYear}-${pad(nextMonth)}-${pad(nextDay)}`;
}

/**
 * The next one's due date: from the task's due date, or from the day it was completed when it had
 * none (S53-01).
 */
export function nextDueDate(repeat: Repeat, dueDate: string | null, completedOn: string): string {
  const from = dueDate ?? completedOn;
  switch (repeat) {
    case "daily":
      return addDays(from, 1);
    case "weekly":
      return addDays(from, 7);
    case "monthly":
      return addMonths(from, 1);
    case "yearly":
      return addMonths(from, 12);
  }
}
