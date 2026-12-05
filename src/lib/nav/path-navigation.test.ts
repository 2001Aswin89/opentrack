import { describe, expect, it } from "vitest";

import { legacyHashLocation, parseLocation, pathHref } from "./path-navigation";

/** Addresses without # in the app on the server (docs/TEST-PLAN.md S31-01, S31-02). */

describe("S31-01 paths under /app", () => {
  it("read every screen and its query from the path", () => {
    expect(parseLocation("/app", "/app").route).toEqual({ name: "home" });
    expect(parseLocation("/app", "/app/").route).toEqual({ name: "home" });
    expect(parseLocation("/app", "/app/settings").route).toEqual({ name: "settings" });
    const board = parseLocation("/app", "/app/projects/WEB/board?task=WEB-12&q=copy");
    expect(board.route).toEqual({ name: "project", key: "WEB", view: "board" });
    expect(board.search.get("task")).toBe("WEB-12");
    expect(board.search.get("q")).toBe("copy");
    expect(parseLocation("/app", "/app/projects/WEB/settings").route).toEqual({
      name: "project-settings",
      key: "WEB",
    });
  });

  it("call an unknown path, or one outside the base, not found", () => {
    expect(parseLocation("/app", "/app/nowhere").route).toEqual({
      name: "not-found",
      path: "/nowhere",
    });
    expect(parseLocation("/app", "/apple").route).toMatchObject({ name: "not-found" });
  });

  it("make hrefs that parse back to the same screen", () => {
    expect(pathHref("/app", { name: "home" })).toBe("/app");
    expect(pathHref("/app", { name: "home" }, { q: "x" })).toBe("/app?q=x");
    const href = pathHref("/app", { name: "project", key: "WEB", view: "list" }, { task: "WEB-1" });
    expect(href).toBe("/app/projects/WEB/list?task=WEB-1");
    expect(parseLocation("/app", href).route).toEqual({
      name: "project",
      key: "WEB",
      view: "list",
    });
  });
});

describe("S31-02 old links with #", () => {
  it("become the same address without it", () => {
    expect(legacyHashLocation("/app", "#/projects/WEB/board?task=WEB-2")).toBe(
      "/app/projects/WEB/board?task=WEB-2",
    );
    expect(legacyHashLocation("/app", "#/")).toBe("/app");
    expect(legacyHashLocation("/app", "")).toBeNull();
    expect(legacyHashLocation("/app", "#main")).toBeNull();
  });
});
