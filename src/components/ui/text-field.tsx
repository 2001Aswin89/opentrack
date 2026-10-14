"use client";

import { WarningCircleIcon } from "@phosphor-icons/react/dist/ssr";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Input, type InputProps } from "./input";

type TextFieldProps = Omit<InputProps, "id"> & {
  label: ReactNode;
  helper?: ReactNode;
  error?: ReactNode;
};

/** Label above, helper and error below, all wired for screen readers (DESIGN.md section 9). */
export function TextField({ label, helper, error, className, ...inputProps }: TextFieldProps) {
  const id = useId();
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...inputProps}
      />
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
