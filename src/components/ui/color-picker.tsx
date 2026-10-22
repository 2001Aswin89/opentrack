"use client";

import { CheckIcon } from "@phosphor-icons/react";
import { useId } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { PALETTE, paletteVar, type PaletteColor } from "@/shared/palette";

/**
 * Preset colour swatches (LLD-frontend 4.2) as native radio buttons, so arrow keys and screen
 * readers work without extra code. Colour names are announced; the swatch is decoration.
 */
export function ColorPicker({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: PaletteColor;
  onChange: (color: PaletteColor) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-col" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium text-fg">{label}</legend>
      <div className="flex flex-wrap gap-1">
        {PALETTE.map((color) => (
          <label
            key={color}
            className={cn(
              "inline-flex size-(--size-icon-button) cursor-pointer items-center justify-center rounded-control",
              "transition-feedback hover:bg-surface-muted has-[:disabled]:cursor-default",
              "has-[:focus-visible]:outline-(length:--focus-width) has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-solid",
            )}
          >
            <input
              type="radio"
              name={name}
              value={color}
              checked={value === color}
              onChange={() => onChange(color)}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="inline-flex size-5 items-center justify-center rounded-full text-canvas peer-checked:ring-2 peer-checked:ring-fg peer-checked:ring-offset-2 peer-checked:ring-offset-surface"
              style={{ backgroundColor: paletteVar(color, "dot") }}
            >
              {value === color ? <CheckIcon weight="bold" className="size-3" /> : null}
            </span>
            <span className="sr-only">{t(`palette.${color}`)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
