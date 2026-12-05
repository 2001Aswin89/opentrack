"use client";

import { WarningCircleIcon } from "@phosphor-icons/react/dist/ssr";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/cn";

export type FieldControlProps = {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

type FormFieldProps = {
  label: ReactNode;
  helper?: ReactNode;
  error?: ReactNode;
  className?: string;
  /** Renders the control with the ids that connect it to its label, helper and error. */
  children: (control: FieldControlProps) => ReactNode;
};

/** Label above, helper and error below, all wired for screen readers (DESIGN.md section 9). */
export function FormField({ label, helper, error, className, children }: FormFieldProps) {
  const id = useId();
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })}
      {error ? (
        <p id={errorId} className="flex items-center gap-1 text-sm text-danger">
          <WarningCircleIcon aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {helper ? (
        <p id={helperId} className="text-xs text-fg-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
}
