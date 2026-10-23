"use client";

import { Tooltip as TooltipPrimitive } from "radix-ui";
import type { ReactNode } from "react";

import { Button, type ButtonProps } from "./button";

/** One provider at the app root sets the shared delay. */
export const TooltipProvider = TooltipPrimitive.Provider;

/**
 * A short hint on hover and keyboard focus (DESIGN.md 7). Never the only place information lives:
 * the trigger keeps its own accessible name.
 */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          sideOffset={6}
          className="z-(--layer-tooltip) max-w-60 rounded-chip bg-ink px-2 py-1 text-xs text-ink-fg shadow-2 data-[state=closed]:pointer-events-none! data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in"
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

type IconButtonProps = Omit<ButtonProps, "size" | "aria-label" | "children"> & {
  /** Accessible name and tooltip text. */
  label: string;
  icon: ReactNode;
};

/** Icon-only button: always an aria-label and a matching tooltip (LLD-frontend 4.1). */
export function IconButton({ label, icon, variant = "ghost", ...props }: IconButtonProps) {
  return (
    <Tooltip content={label}>
      <Button variant={variant} size="icon" aria-label={label} {...props}>
        <span aria-hidden className="inline-flex [&_svg]:size-4">
          {icon}
        </span>
      </Button>
    </Tooltip>
  );
}
