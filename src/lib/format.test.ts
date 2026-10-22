import { describe, expect, it } from "vitest";

import { formatCalendarDate, formatNumericDate, formatRelativeTime } from "./format";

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

describe("formatNumericDate", () => {
  it("shows the date as a date field does, in the viewer's order", () => {
    expect(formatNumericDate("2027-01-05", "en-GB")).toBe("05/01/2027");
    expect(formatNumericDate("2027-01-05", "en-US")).toBe("01/05/2027");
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
