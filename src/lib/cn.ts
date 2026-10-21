import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Token scales exposed by src/app/globals.css (`@theme inline`). tailwind-merge must know them
 * to resolve conflicts correctly (for example `text-fg-muted` is a colour, `text-sm` a size).
 * A unit test fails if this list and globals.css disagree.
 */
export const TOKEN_SCALES = {
  color: [
    "canvas",
    "surface",
    "surface-muted",
    "surface-raised",
    "border",
    "border-strong",
    "fg",
    "fg-secondary",
    "fg-muted",
    "accent",
    "accent-strong",
    "accent-subtle",
    "accent-fill",
    "accent-fill-fg",
    "accent-fill-hover",
    "ink",
    "ink-fg",
    "ink-hover",
    "danger",
    "danger-fill",
    "danger-fill-fg",
    "danger-fill-hover",
    "warning",
    "success",
    "overlay",
  ],
  text: ["xs", "sm", "base", "md", "lg", "xl", "2xl", "3xl", "display"],
  radius: ["control", "chip", "card", "dialog"],
  shadow: ["1", "2", "3"],
  ease: ["standard"],
} as const;

/** Tailwind's colour keywords. They are not design values, but tailwind-merge must know them. */
const COLOR_KEYWORDS = ["transparent", "current", "inherit"];

const twMerge = extendTailwindMerge({
  override: {
    theme: {
      color: [...TOKEN_SCALES.color, ...COLOR_KEYWORDS],
      text: [...TOKEN_SCALES.text],
      radius: [...TOKEN_SCALES.radius],
      shadow: [...TOKEN_SCALES.shadow],
      ease: [...TOKEN_SCALES.ease],
    },
  },
});

/** Joins class names and resolves Tailwind conflicts (later classes win). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
