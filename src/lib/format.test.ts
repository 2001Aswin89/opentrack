import { describe, expect, it } from "vitest";

import { formatCalendarDate } from "./format";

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
