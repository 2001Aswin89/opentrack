import type { InputHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

/** Text input (docs/DESIGN.md section 9). Use TextField for a labelled field. */
export function Input({ className, type = "text", ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        "h-(--size-control) w-full min-w-0 rounded-control border border-border-strong bg-surface px-2.5 text-fg",
        "placeholder:text-fg-muted",
        "aria-invalid:border-danger disabled:opacity-(--opacity-disabled) read-only:border-border read-only:bg-surface-muted read-only:text-fg-secondary",
        className,
      )}
      {...props}
    />
  );
}
