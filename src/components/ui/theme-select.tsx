"use client";

import { DesktopIcon, MoonIcon, SunIcon, type Icon } from "@phosphor-icons/react";
import { useId } from "react";

import { cn } from "@/lib/cn";
import { t, type MessageKey } from "@/lib/i18n";
import { THEME_PREFERENCES, type ThemePreference } from "@/lib/theme/theme";
import { useTheme } from "@/lib/theme/theme-provider";

const OPTIONS: Record<ThemePreference, { label: MessageKey; icon: Icon }> = {
  system: { label: "theme.system", icon: DesktopIcon },
  light: { label: "theme.light", icon: SunIcon },
  dark: { label: "theme.dark", icon: MoonIcon },
};

/**
 * System / Light / Dark choice (DESIGN.md 3.7). Native radio buttons, so arrow keys, labels and
 * screen readers work without extra code.
 */
export function ThemeSelect({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme();
  // Each selector needs its own radio group; same-named radios form one group per document.
  const groupName = useId();

  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="sr-only">{t("theme.label")}</legend>
      <div className="inline-flex rounded-control border border-border-strong bg-surface p-0.5">
        {THEME_PREFERENCES.map((option) => {
          const { label, icon: OptionIcon } = OPTIONS[option];
          return (
            <label
              key={option}
              className={cn(
                "inline-flex h-(--size-control-compact) cursor-pointer items-center gap-1.5 rounded-chip px-2 text-sm text-fg-secondary",
                "transition-[background-color,color] duration-(--motion-fast) ease-standard hover:text-fg",
                "has-[:checked]:bg-surface-muted has-[:checked]:text-fg",
                "has-[:focus-visible]:outline-(length:--focus-width) has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-solid",
              )}
            >
              <input
                type="radio"
                name={groupName}
                value={option}
                checked={preference === option}
                onChange={() => setPreference(option)}
                className="sr-only"
              />
              <OptionIcon aria-hidden className="size-4" />
              {t(label)}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
