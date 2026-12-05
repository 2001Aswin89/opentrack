import { RepeatIcon } from "@phosphor-icons/react";

import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { repeatName } from "./repeat";

/** A repeating task's mark on its card and list row (S53-06); nothing when it does not repeat. */
export function RepeatMark({ repeat }: { repeat: Task["repeat"] }) {
  if (repeat === null) return null;
  const name = t(repeatName(repeat));
  return (
    <span className="inline-flex items-center text-fg-secondary" title={name}>
      <RepeatIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">{t("repeat.mark", { repeat: name.toLocaleLowerCase() })}</span>
    </span>
  );
}
