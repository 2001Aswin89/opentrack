import { describe, expect, it } from "vitest";

import { formatCalendarDate, formatRelativeTime, formatWeekdayDate } from "./format";

describe("formatCalendarDate", () => {
  it("shows day and month in the current year", () => {
    expect(formatCalendarDate("2026-10-14", "2026-10-01", "en-GB")).toBe("14 Oct");
  });

  it("adds the year outside the current year", () => {
    expect(formatCalendarDate("2027-01-02", "2026-10-01", "en-GB")).toBe("2 Jan 2027");
  });

  it("keeps the calendar day whatever the time zone", () => {
    expect(formatCalendarDate("2026-01-01", "2026-06-01", "en-GB")).toBe("1 Jan");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date(2026, 9, 14, 12, 0);
  const at = (days: number, hours = 0) =>
    new Date(now.getTime() + (days * 24 + hours) * 3_600_000).toISOString();

  it("reads recent times relatively", () => {
    expect(formatRelativeTime(at(0), now, "en-GB")).toBe("now");
    expect(formatRelativeTime(at(0, -3), now, "en-GB")).toBe("3 hours ago");
    expect(formatRelativeTime(at(-1), now, "en-GB")).toBe("yesterday");
    expect(formatRelativeTime(at(-6), now, "en-GB")).toBe("6 days ago");
  });

  it("shows a date from 7 days away", () => {
    expect(formatRelativeTime(at(-7), now, "en-GB")).toBe("7 Oct");
    expect(formatRelativeTime(new Date(2025, 0, 2).toISOString(), now, "en-GB")).toBe("2 Jan 2025");
  });
});

describe("S55-01 a date with its weekday", () => {
  it("names the day, and the year outside this one", () => {
    expect(formatWeekdayDate("2026-11-06", "2026-11-04", "en-GB")).toBe("Fri 6 Nov");
    expect(formatWeekdayDate("2026-11-06", "2026-11-04", "en-US")).toBe("Fri, Nov 6");
    expect(formatWeekdayDate("2027-01-04", "2026-11-04", "en-US")).toBe("Mon, Jan 4, 2027");
  });
});
