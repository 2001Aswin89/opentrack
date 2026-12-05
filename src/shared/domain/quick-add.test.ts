import { describe, expect, it } from "vitest";

import { parseQuickAdd } from "./quick-add";

const today = "2026-10-22";
const labels = [
  { id: "design", name: "Design" },
  { id: "feedback", name: "Client feedback" },
];
const parse = (text: string) => parseQuickAdd(text, { today, labels });

describe("quick-add shortcuts", () => {
  it("S12-01 sets the priority by name or number, the last one winning", () => {
    expect(parse("Send invoice !high")).toMatchObject({ title: "Send invoice", priority: 3 });
    expect(parse("!URGENT Fix the form")).toMatchObject({ title: "Fix the form", priority: 4 });
    expect(parse("Tidy !low !2").priority).toBe(2);
    expect(parse("Call !1").priority).toBe(1);
    expect(parse("Plan !5 !soon !constructor")).toMatchObject({
      title: "Plan !5 !soon !constructor",
    });
    expect(parse("Plan !5").priority).toBeUndefined();
  });

  it("S12-02 sets the due date; an impossible date stays in the title", () => {
    expect(parse("Pay rent ^today").dueDate).toBe(today);
    expect(parse("Pay rent ^Tomorrow").dueDate).toBe("2026-10-23");
    expect(parse("Launch ^2026-11-03")).toMatchObject({ title: "Launch", dueDate: "2026-11-03" });
    expect(parse("Launch ^2026-02-30")).toMatchObject({ title: "Launch ^2026-02-30" });
    expect(parse("Launch ^soon").dueDate).toBeUndefined();
  });

  it("S44-02 sets the due date to the coming weekday, today included", () => {
    // 2026-10-22 is a Thursday.
    expect(parse("Call the printer ^friday")).toMatchObject({
      title: "Call the printer",
      dueDate: "2026-10-23",
    });
    expect(parse("Weekly review ^Thursday").dueDate).toBe(today);
    expect(parse("Weekly review ^thu").dueDate).toBe(today);
    expect(parse("Pay staff ^MON").dueDate).toBe("2026-10-26");
    expect(parse("Plan ^wednesday").dueDate).toBe("2026-10-28");
    expect(parse("Market ^sun").dueDate).toBe("2026-10-25");
    expect(parse("Market ^sundays")).toMatchObject({ title: "Market ^sundays" });
  });

  it("S12-03 adds existing labels ignoring case, once each; unknown words stay", () => {
    expect(parse("Banner #design #DESIGN")).toMatchObject({
      title: "Banner",
      labelIds: ["design"],
    });
    expect(parse("Reply #client-feedback").labelIds).toEqual(["feedback"]);
    expect(parse("Fix #1 bug #photos")).toMatchObject({
      title: "Fix #1 bug #photos",
      labelIds: [],
    });
  });

  it("S12-04 @me assigns the task to you; other names stay", () => {
    expect(parse("Review copy @me")).toMatchObject({ title: "Review copy", assignToMe: true });
    expect(parse("Ask @asha")).toMatchObject({ title: "Ask @asha", assignToMe: false });
  });

  it("S12-06 text made only of shortcuts leaves no title", () => {
    expect(parse("  !high ^today #design ")).toMatchObject({ title: "", priority: 3 });
  });

  it("S54-03 makes the task repeat; an unknown *word stays in the title", () => {
    expect(parse("Send the invoice *monthly")).toMatchObject({
      title: "Send the invoice",
      repeat: "monthly",
    });
    expect(parse("Water the plants *DAILY").repeat).toBe("daily");
    expect(parse("Plan *hourly")).toMatchObject({ title: "Plan *hourly" });
    expect(parse("Plan *hourly").repeat).toBeUndefined();
  });
});
