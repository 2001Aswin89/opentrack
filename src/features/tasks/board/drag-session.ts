import type { ColumnIds } from "./dnd";

/** A click this soon after a drag ends is part of the drag, not a request to open the card. */
export const CLICK_AFTER_DRAG_MS = 300;

/**
 * What changes during one drag, read and written only from drag events (never while rendering):
 * the preview order, the order at the drop (for its announcement), when the last drag ended, and
 * the column order for keyboard moves. Kept outside React state so every event sees the latest
 * values without a re-render in between.
 */
export function createDragSession(now: () => number = Date.now) {
  let preview: ColumnIds | null = null;
  let dropped: ColumnIds | null = null;
  let endedAt = Number.NEGATIVE_INFINITY;
  let columnOrder: string[] = [];

  return {
    start(columns: ColumnIds) {
      preview = columns;
      dropped = null;
    },
    preview: () => preview,
    setPreview(next: ColumnIds) {
      preview = next;
    },
    /** Ends the drag; returns the order shown at that moment. */
    end(): ColumnIds | null {
      dropped = preview;
      preview = null;
      endedAt = now();
      return dropped;
    },
    cancel() {
      preview = null;
    },
    /** The order to describe: during a drag, or the one just dropped. */
    shown: (fallback: ColumnIds) => preview ?? dropped ?? fallback,
    endedJustNow: () => now() - endedAt < CLICK_AFTER_DRAG_MS,
    setColumnOrder(order: string[]) {
      columnOrder = order;
    },
    columnOrder: () => columnOrder,
  };
}

export type DragSession = ReturnType<typeof createDragSession>;
