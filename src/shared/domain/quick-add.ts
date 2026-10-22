import { addDays } from "../dates";
import { IsoDateSchema, type Priority } from "../schemas/task";

/**
 * Quick-add shortcuts (LLD-frontend 4.6; TEST-PLAN S12-01 to S12-04): words in a new task's title
 * that set other fields. `!urgent`, `!high`, `!medium`, `!low` or `!1` to `!4` set the priority;
 * `^today`, `^tomorrow` or `^2026-11-03` the due date; `#name` adds an existing label; `@me`
 * assigns the task to you. Anything not understood stays in the title.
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
};

/** "Client-feedback", "client_feedback" and "Client feedback" all name the same label. */
const labelKey = (name: string) => name.toLocaleLowerCase().replace(/[-_]+/g, " ").trim();

function dueDate(text: string, today: string): string | undefined {
  if (text === "today") return today;
  if (text === "tomorrow") return addDays(today, 1);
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
    if (sigil === "@" && lower === "me") {
      result.assignToMe = true;
      continue;
    }
    words.push(word);
  }
  result.title = words.join(" ");
  return result;
}
