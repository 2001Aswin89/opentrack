/**
 * Calendar dates as "YYYY-MM-DD" strings (due dates have no time zone; DESIGN.md 10,
 * LLD-backend 13). Never pass Date objects across the client/server boundary for due dates.
 */

const pad = (value: number) => String(value).padStart(2, "0");

/** The date in the viewer's local time zone. */
export function localIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Adds days to an ISO date without time-zone drift. */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number) as [number, number, number];
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}
