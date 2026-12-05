/**
 * Page sizes shared by the browser store and the server (LLD-backend 6, LLD-frontend 4.3), so a
 * list pages the same way wherever its data comes from.
 */

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;
/** Cards a board column returns before "Show more". */
export const DEFAULT_BOARD_COLUMN_SIZE = 30;

/** A requested page size, kept within 1 and MAX_PAGE_SIZE. */
export const clampPageSize = (limit: number) => Math.min(Math.max(limit, 1), MAX_PAGE_SIZE);

/**
 * Reads a cursor, an opaque string to callers: here the number of tasks to skip. Null when it is
 * not one.
 */
export function parseOffsetCursor(cursor: string | undefined): number | null {
  if (cursor === undefined) return 0;
  const offset = Number(cursor);
  return Number.isInteger(offset) && offset >= 0 ? offset : null;
}
