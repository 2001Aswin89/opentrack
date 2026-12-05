import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, Ref } from "react";

import { cn } from "@/lib/cn";

/** Button styles, defined once (docs/DESIGN.md section 9). */
export const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium",
    "transition-[background-color,border-color,color,transform] duration-(--motion-fast) ease-standard",
    "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-(--opacity-disabled)",
  ],
  {
    variants: {
      variant: {
        primary: "bg-ink text-ink-fg hover:bg-ink-hover",
        secondary: "border border-border-strong bg-surface text-fg hover:bg-surface-muted",
        ghost: "text-fg hover:bg-surface-muted",
        danger: "bg-danger-fill text-danger-fill-fg hover:bg-danger-fill-hover",
        accent: "bg-accent-fill text-accent-fill-fg hover:bg-accent-fill-hover",
      },
      size: {
        default: "h-(--size-control) px-3 text-base",
        compact: "h-(--size-control-compact) px-2.5 text-sm",
        icon: "size-(--size-icon-button) p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Shows a shimmer sweep and marks the button busy while a request runs. */
    pending?: boolean;
    /** For moving focus back to the button, as after cancelling what it opened (S44-01). */
    ref?: Ref<HTMLButtonElement>;
  };

export function Button({
  className,
  variant,
  size,
  pending = false,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        buttonVariants({ variant, size }),
        // Busy, not unavailable: keep full strength so the shimmer reads clearly.
        pending && "pending-shimmer disabled:opacity-100",
        className,
      )}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {children}
    </button>
  );
}
