"use client";

import type { ReactNode, TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

import { FormField } from "./form-field";
import { Input, type InputProps } from "./input";

type FieldProps = { label: ReactNode; helper?: ReactNode; error?: ReactNode };

/** A labelled single-line input. */
export function TextField({
  label,
  helper,
  error,
  className,
  ...inputProps
}: Omit<InputProps, "id"> & FieldProps) {
  return (
    <FormField label={label} helper={helper} error={error} className={className}>
      {(control) => <Input {...control} {...inputProps} />}
    </FormField>
  );
}

/** A labelled multi-line input, for descriptions. */
export function TextAreaField({
  label,
  helper,
  error,
  className,
  ...textareaProps
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & FieldProps) {
  return (
    <FormField label={label} helper={helper} error={error} className={className}>
      {(control) => (
        <textarea
          rows={3}
          {...control}
          {...textareaProps}
          className={cn(
            "min-h-20 w-full min-w-0 resize-y rounded-control border border-border-strong bg-surface px-2.5 py-1.5 text-fg",
            "placeholder:text-fg-muted aria-invalid:border-danger disabled:opacity-(--opacity-disabled)",
          )}
        />
      )}
    </FormField>
  );
}
