import { WarningCircleIcon } from "@phosphor-icons/react";

/**
 * An inline error under a field (DESIGN.md 9: danger text with an icon). Give the field
 * `aria-invalid` and `aria-describedby={id}` so screen readers read it with the field.
 */
export function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex basis-full items-center gap-1.5 text-sm text-danger">
      <WarningCircleIcon aria-hidden className="size-4 shrink-0" />
      {message}
    </p>
  );
}
