/**
 * Date formatting with the viewer's locale (DESIGN.md section 10). Dates without a time
 * ("YYYY-MM-DD") are calendar days and are never shifted by time zone.
 */

function calendarDay(isoDate: string): Date {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** "14 Oct", or "14 Oct 2027" outside the current year. */
export function formatCalendarDate(isoDate: string, today: string, locale?: string): string {
  const sameYear = isoDate.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(calendarDay(isoDate));
}
