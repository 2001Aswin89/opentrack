"use client";

import { Popover as PopoverPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

/** Pickers that need more than a menu, such as labels with a search field (DESIGN.md 9). */
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({
  className,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={6}
        collisionPadding={8}
        align="start"
        className={cn(
          "z-(--layer-popover) w-72 max-w-[calc(100vw-1rem)] rounded-card border border-border bg-surface-raised p-2 shadow-2 outline-none",
          "data-[state=closed]:pointer-events-none! data-[state=closed]:animate-popover-out data-[state=open]:animate-popover-in",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
