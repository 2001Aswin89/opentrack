import type { ReactNode } from "react";

import { paletteVar, type PaletteColor } from "@/shared/palette";

type CategoryChipProps = {
  color: PaletteColor;
  children: ReactNode;
};

/** A label chip in one of the category colours (docs/DESIGN.md sections 3.5 and 9). */
export function CategoryChip({ color, children }: CategoryChipProps) {
  return (
    <span
      className="inline-flex max-w-40 items-center truncate rounded-chip px-1.5 py-0.5 text-xs font-medium"
      style={{ color: paletteVar(color, "fg"), backgroundColor: paletteVar(color, "bg") }}
    >
      {children}
    </span>
  );
}
