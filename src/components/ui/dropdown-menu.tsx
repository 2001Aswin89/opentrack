"use client";

import { CheckIcon } from "@phosphor-icons/react";
import { DropdownMenu as MenuPrimitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Menus (DESIGN.md 9): raised surface, elevation 2, full keyboard support from Radix.
 * Non-modal: focus still moves into the menu and Escape or a click outside closes it, but the
 * rest of the page is not hidden from screen readers while it stays focusable (axe
 * aria-hidden-focus).
 */
export function DropdownMenu(props: ComponentProps<typeof MenuPrimitive.Root>) {
  return <MenuPrimitive.Root modal={false} {...props} />;
}
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;

const itemClass = cn(
  "relative flex min-h-(--size-control) cursor-default items-center gap-2 rounded-chip px-2 text-sm text-fg outline-none select-none",
  "data-[highlighted]:bg-surface-muted data-[disabled]:opacity-(--opacity-disabled)",
);

export function DropdownMenuContent({
  className,
  children,
  ...props
}: ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={6}
        collisionPadding={8}
        className={cn(
          "z-(--layer-popover) min-w-48 overflow-y-auto overscroll-contain rounded-card border border-border bg-surface-raised p-1 shadow-2",
          "data-[state=closed]:pointer-events-none! data-[state=closed]:animate-popover-out data-[state=open]:animate-popover-in",
          className,
        )}
        {...props}
      >
        {children}
      </MenuPrimitive.Content>
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  className,
  ...props
}: ComponentProps<typeof MenuPrimitive.Item>) {
  return <MenuPrimitive.Item className={cn(itemClass, className)} {...props} />;
}

export function DropdownMenuRadioItem({
  children,
  className,
  ...props
}: ComponentProps<typeof MenuPrimitive.RadioItem>) {
  return (
    <MenuPrimitive.RadioItem className={cn(itemClass, "ps-7", className)} {...props}>
      <MenuPrimitive.ItemIndicator className="absolute start-2 inline-flex">
        <CheckIcon aria-hidden className="size-4" />
      </MenuPrimitive.ItemIndicator>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return (
    <MenuPrimitive.Label className="px-2 py-1.5 text-xs font-medium text-fg-muted">
      {children}
    </MenuPrimitive.Label>
  );
}

export function DropdownMenuSeparator() {
  return <MenuPrimitive.Separator className="my-1 h-px bg-border" />;
}

/** A menu item that toggles; the menu stays open, so several can be chosen in a row. */
export function DropdownMenuCheckboxItem({
  children,
  className,
  onSelect,
  ...props
}: ComponentProps<typeof MenuPrimitive.CheckboxItem>) {
  return (
    <MenuPrimitive.CheckboxItem
      className={cn(itemClass, "ps-7", className)}
      onSelect={(event) => {
        event.preventDefault();
        onSelect?.(event);
      }}
      {...props}
    >
      <MenuPrimitive.ItemIndicator className="absolute start-2 inline-flex">
        <CheckIcon aria-hidden className="size-4" />
      </MenuPrimitive.ItemIndicator>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}
