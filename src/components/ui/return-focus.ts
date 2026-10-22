"use client";

import { useRef } from "react";

/**
 * A Radix dialog opened by something other than its own trigger (a shortcut, a command, a guard)
 * sends focus nowhere when it closes. These handlers send it back to whatever had focus when the
 * dialog opened (WCAG 2.4.3); spread them on the dialog's content.
 */
export function useReturnFocus() {
  const returnTo = useRef<HTMLElement | null>(null);
  return {
    // Runs before the dialog moves focus inside, so this is still the element that had it.
    onOpenAutoFocus: () => {
      const active = document.activeElement;
      returnTo.current = active instanceof HTMLElement ? active : null;
    },
    onCloseAutoFocus: (event: Event) => {
      const target = returnTo.current;
      returnTo.current = null;
      if (!target?.isConnected) return;
      event.preventDefault();
      target.focus();
    },
  };
}
