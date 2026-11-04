/**
 * Date formatting with the viewer's locale (DESIGN.md section 10). Dates without a time
 * ("YYYY-MM-DD") are calendar days and are never shifted by time zone.
 */

/**
 * Creating an Intl formatter is slow (a long list formats hundreds of dates), so each one is made
 * once per locale and options, then reused (docs/PERFORMANCE.md).
 */
const formatters = new Map<string, Intl.DateTimeFormat | Intl.RelativeTimeFormat>();

function dateFormat(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `date|${locale ?? ""}|${JSON.stringify(options)}`;
  let format = formatters.get(key) as Intl.DateTimeFormat | undefined;
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, format);
  }
  return format;
}

function relativeFormat(locale: string | undefined) {
  const key = `relative|${locale ?? ""}`;
  let format = formatters.get(key) as Intl.RelativeTimeFormat | undefined;
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    formatters.set(key, format);
  }
  return format;
}

function calendarDay(isoDate: string): Date {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** "14 Oct", or "14 Oct 2027" outside the current year. */
export function formatCalendarDate(isoDate: string, today: string, locale?: string): string {
  const sameYear = isoDate.slice(0, 4) === today.slice(0, 4);
  return dateFormat(locale, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(calendarDay(isoDate));
}

/** "Fri, 6 Nov": a date with its weekday, for planning a week (Upcoming, S55-01). */
export function formatWeekdayDate(isoDate: string, today: string, locale?: string): string {
  const sameYear = isoDate.slice(0, 4) === today.slice(0, 4);
  return dateFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(calendarDay(isoDate));
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const RELATIVE_DAYS = 7;

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", MS_PER_DAY],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
];

/**
 * A timestamp as "2 days ago" or "in 3 hours" within the last 7 days, otherwise as a date
 * ("12 Nov"), per DESIGN.md section 10. Under a minute reads as "now".
 */
export function formatRelativeTime(iso: string, now: Date, locale?: string): string {
  const time = new Date(iso);
  const diff = time.getTime() - now.getTime();
  if (Math.abs(diff) >= RELATIVE_DAYS * MS_PER_DAY) {
    const sameYear = time.getFullYear() === now.getFullYear();
    return dateFormat(locale, {
      day: "numeric",
      month: "short",
      ...(sameYear ? {} : { year: "numeric" }),
    }).format(time);
  }
  const format = relativeFormat(locale);
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(diff) >= size) return format.format(Math.round(diff / size), unit);
  }
  return format.format(0, "second");
}

/** The full date and time, for a tooltip next to a relative time. */
export function formatDateTime(iso: string, locale?: string): string {
  return dateFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}
