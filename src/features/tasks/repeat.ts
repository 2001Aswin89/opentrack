import type { MessageKey } from "@/lib/i18n";
import { REPEATS, type Repeat } from "@/shared/domain/repeat";

/** What each repeat is called (S53-06); anything else reads as not repeating. */
const NAMES: Record<Repeat, MessageKey> = {
  daily: "repeat.daily",
  weekly: "repeat.weekly",
  monthly: "repeat.monthly",
  yearly: "repeat.yearly",
};

export function repeatName(repeat: string | null): MessageKey {
  return (REPEATS as readonly string[]).includes(repeat ?? "")
    ? NAMES[repeat as Repeat]
    : "repeat.none";
}
