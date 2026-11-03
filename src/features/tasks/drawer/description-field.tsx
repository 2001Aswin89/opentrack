"use client";

import dynamic from "next/dynamic";
import { Tabs } from "radix-ui";
import { useId, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { TASK_DESCRIPTION_MAX_LENGTH } from "@/shared/schemas/task";

/** The renderer loads the first time Preview opens, not with the page. */
const MarkdownText = dynamic(() => import("@/components/markdown-text"), {
  loading: () => (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  ),
});

type Mode = "write" | "preview";

/**
 * The task description (LLD-frontend 4.5; TEST-PLAN S13-01, S13-03, S13-04): Markdown written in
 * a text area, with a preview. Saving is unchanged: it is the parent's autosave, and leaving the
 * text area (for Preview, say) saves at once. Archived projects open on the preview.
 */
export function DescriptionField({
  value,
  readOnly,
  onChange,
  onBlur,
}: {
  value: string;
  readOnly: boolean;
  onChange: (description: string) => void;
  onBlur: () => void;
}) {
  const [mode, setMode] = useState<Mode>(readOnly ? "preview" : "write");
  const id = useId();
  const labelClass = "text-sm font-medium text-fg";

  return (
    <Tabs.Root
      value={mode}
      onValueChange={(next) => setMode(next === "preview" ? "preview" : "write")}
      className="flex flex-col gap-1.5"
    >
      <div className="flex items-center justify-between gap-2">
        {mode === "write" ? (
          <label htmlFor={`${id}-text`} className={labelClass}>
            {t("drawer.description")}
          </label>
        ) : (
          <span className={labelClass}>{t("drawer.description")}</span>
        )}
        <Tabs.List
          aria-label={t("markdown.modeLabel")}
          className="flex rounded-control border border-border p-0.5"
        >
          {(["write", "preview"] as const).map((option) => (
            <Tabs.Trigger
              key={option}
              value={option}
              className={cn(
                "h-(--size-control-compact) rounded-chip px-2 text-xs font-medium text-fg-secondary",
                "transition-feedback hover:text-fg data-[state=active]:bg-surface-muted data-[state=active]:text-fg",
              )}
            >
              {t(option === "write" ? "markdown.write" : "markdown.preview")}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </div>
      <Tabs.Content value="write">
        <textarea
          id={`${id}-text`}
          name="description"
          rows={5}
          maxLength={TASK_DESCRIPTION_MAX_LENGTH}
          value={value}
          readOnly={readOnly}
          placeholder={readOnly ? undefined : t("drawer.descriptionPlaceholder")}
          aria-describedby={`${id}-hint`}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          className="min-h-20 w-full min-w-0 resize-y rounded-control border border-border-strong bg-surface px-2.5 py-1.5 text-fg placeholder:text-fg-muted read-only:border-border read-only:bg-surface-muted"
        />
        <p id={`${id}-hint`} className="mt-1 text-xs text-fg-muted">
          {t("markdown.hint")}
        </p>
      </Tabs.Content>
      <Tabs.Content
        value="preview"
        className="min-h-20 rounded-control border border-border px-2.5 py-2"
      >
        {value.trim() ? (
          <MarkdownText text={value} />
        ) : (
          <p className="text-sm text-fg-muted">{t("markdown.empty")}</p>
        )}
      </Tabs.Content>
    </Tabs.Root>
  );
}
