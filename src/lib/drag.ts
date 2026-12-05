/**
 * When a press becomes a drag (LLD-frontend 6.1), shared by the board and the statuses editor so
 * both lists feel the same.
 */

/** A press this long starts a drag on touch screens; shorter is a tap. */
export const TOUCH_DELAY_MS = 200;
export const TOUCH_TOLERANCE_PX = 8;
/** The mouse must move this far before a drag starts, so a click stays a click. */
export const POINTER_DISTANCE_PX = 6;
/** Under this, moved items jump into place instead of sliding (DESIGN.md 8). */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
