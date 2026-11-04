import { addDays } from "../dates";
import { REPEATS, type Repeat } from "./repeat";
import { IsoDateSchema, type Priority } from "../schemas/task";

/**
 * Quick-add shortcuts (LLD-frontend 4.6; TEST-PLAN S12-01 to S12-04): words in a new task's title
 * that set other fields. `!urgent`, `!high`, `!medium`, `!low` or `!1` to `!4` set the priority;
 * `^today`, `^tomorrow`, a weekday (`^friday`, `^fri`) or `^2026-11-03` the due date; `#name` adds an existing label; `@me`
 * assigns the task to you; `*weekly` (or `*daily`, `*monthly`, `*yearly`) makes it repeat (S54-03).
 * Anything not understood stays in the title.
 */

const PRIORITY_WORDS: Readonly<Record<string, Priority>> = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
  "1": 1,
  "2": 2,
  "3": 3,
  "4": 4,
};

export type QuickAddResult = {
  /** The text without the shortcuts, words separated by single spaces. */
  title: string;
  priority?: Priority;
  dueDate?: string;
  labelIds: string[];
  assignToMe: boolean;
  repeat?: Repeat;
};

/** Weekdays by name and short name, Sunday first like `Date.getUTCDay()` (S44-02). */
const WEEKDAYS = [
  ["sunday", "sun"],
  ["monday", "mon"],
  ["tuesday", "tue"],
  ["wednesday", "wed"],
  ["thursday", "thu"],
  ["friday", "fri"],
  ["saturday", "sat"],
] as const;

/** The coming `weekday` (0 is Sunday) on or after `today`: "^friday" on a Friday is today. */
function comingWeekday(today: string, weekday: number): string {
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  const current = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDays(today, (weekday - current + 7) % 7);
}

/** "Client-feedback", "client_feedback" and "Client feedback" all name the same label. */
const labelKey = (name: string) => name.toLocaleLowerCase().replace(/[-_]+/g, " ").trim();

function dueDate(text: string, today: string): string | undefined {
  if (text === "today") return today;
  if (text === "tomorrow") return addDays(today, 1);
  const weekday = WEEKDAYS.findIndex((names) => (names as readonly string[]).includes(text));
  if (weekday >= 0) return comingWeekday(today, weekday);
  return IsoDateSchema.safeParse(text).success ? text : undefined;
}

export function parseQuickAdd(
  text: string,
  context: { today: string; labels: readonly { id: string; name: string }[] },
): QuickAddResult {
  const labels = new Map(context.labels.map((label) => [labelKey(label.name), label.id]));
  const result: QuickAddResult = { title: "", labelIds: [], assignToMe: false };
  const words: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const sigil = word[0];
    const rest = word.slice(1);
    const lower = rest.toLocaleLowerCase();
    if (sigil === "!" && Object.hasOwn(PRIORITY_WORDS, lower)) {
      result.priority = PRIORITY_WORDS[lower];
      continue;
    }
    const due = sigil === "^" ? dueDate(lower, context.today) : undefined;
    if (due) {
      result.dueDate = due;
      continue;
    }
    const labelId = sigil === "#" ? labels.get(labelKey(rest)) : undefined;
    if (labelId) {
      if (!result.labelIds.includes(labelId)) result.labelIds.push(labelId);
      continue;
    }
    if (sigil === "*" && (REPEATS as readonly string[]).includes(lower)) {
      result.repeat = lower as Repeat;
      continue;
    }
    if (sigil === "@" && lower === "me") {
      result.assignToMe = true;
      continue;
    }
    words.push(word);
  }
  result.title = words.join(" ");
  return result;
}
