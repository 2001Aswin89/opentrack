import { describe, expect, it } from "vitest";

import { nextDueDate } from "./repeat";

/** The next due date of a repeating task (docs/TEST-PLAN.md S53-01). */
describe("S53-01 the next due date follows the rule", () => {
  it("adds a day, a week, a month or a year to the due date", () => {
    expect(nextDueDate("daily", "2026-11-04", "2026-11-10")).toBe("2026-11-05");
    expect(nextDueDate("weekly", "2026-12-28", "2026-12-28")).toBe("2027-01-04");
    expect(nextDueDate("monthly", "2026-11-04", "2026-11-04")).toBe("2026-12-04");
    expect(nextDueDate("monthly", "2026-12-15", "2026-12-15")).toBe("2027-01-15");
    expect(nextDueDate("yearly", "2026-11-04", "2026-11-04")).toBe("2027-11-04");
  });

  it("keeps to the month's last day when the next month is shorter", () => {
    expect(nextDueDate("monthly", "2027-01-31", "2027-01-31")).toBe("2027-02-28");
    expect(nextDueDate("monthly", "2028-01-31", "2028-01-31")).toBe("2028-02-29");
    expect(nextDueDate("monthly", "2026-03-31", "2026-03-31")).toBe("2026-04-30");
    expect(nextDueDate("yearly", "2028-02-29", "2028-02-29")).toBe("2029-02-28");
  });

  it("counts from the day it was completed when there was no due date", () => {
    expect(nextDueDate("weekly", null, "2026-11-04")).toBe("2026-11-11");
  });
});
