import { describe, expect, it } from "vitest";

import { CLICK_AFTER_DRAG_MS, createDragSession } from "./drag-session";

describe("drag session", () => {
  it("S6-20 a click right after a drag is part of the drag; a later click opens the card", () => {
    let now = 1000;
    const session = createDragSession(() => now);
    expect(session.endedJustNow()).toBe(false);
    session.start({ todo: ["a"] });
    session.end();
    expect(session.endedJustNow()).toBe(true);
    now += CLICK_AFTER_DRAG_MS;
    expect(session.endedJustNow()).toBe(false);
  });

  it("S6-24 describes the preview while dragging and the dropped order right after", () => {
    const session = createDragSession();
    const shown = { todo: ["a"], done: [] };
    session.start(shown);
    session.setPreview({ todo: [], done: ["a"] });
    expect(session.shown(shown)).toEqual({ todo: [], done: ["a"] });
    expect(session.end()).toEqual({ todo: [], done: ["a"] });
    expect(session.preview()).toBeNull();
    expect(session.shown(shown)).toEqual({ todo: [], done: ["a"] });
    session.start(shown);
    session.cancel();
    expect(session.shown(shown)).toEqual(shown);
  });
});
