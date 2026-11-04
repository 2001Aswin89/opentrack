import { describe, expect, it } from "vitest";

import { hashHref, parseHash } from "./hash-navigation";
import { pathToRoute, routeToLocation, routeToPath, type Route } from "./routes";

describe("S1-05 routes", () => {
  const cases: [string, Route][] = [
    ["/", { name: "home" }],
    ["/projects/WEB/list", { name: "project", key: "WEB", view: "list" }],
    ["/projects/WEB/board", { name: "project", key: "WEB", view: "board" }],
    ["/dev/ui", { name: "kitchen-sink" }],
    ["/settings", { name: "settings" }],
    ["/projects/WEB/settings", { name: "project-settings", key: "WEB" }],
  ];

  it.each(cases)("round-trips %s", (path, route) => {
    expect(pathToRoute(path)).toEqual(route);
    expect(routeToPath(route)).toBe(path);
  });

  it("S6-25 leaves the view out when the path has none", () => {
    expect(pathToRoute("/projects/WEB")).toEqual({ name: "project", key: "WEB" });
    expect(routeToPath({ name: "project", key: "WEB" })).toBe("/projects/WEB");
  });

  it("S50-04 has an address for Upcoming", () => {
    expect(pathToRoute("/upcoming")).toEqual({ name: "upcoming" });
    expect(routeToPath({ name: "upcoming" })).toBe("/upcoming");
  });

  it("S44-03 reads /projects alone as the project list", () => {
    expect(pathToRoute("/projects")).toEqual({ name: "home" });
    expect(pathToRoute("/projects/")).toEqual({ name: "home" });
  });

  it("reports unknown paths as not found", () => {
    expect(pathToRoute("/projects/WEB/calendar")).toEqual({
      name: "not-found",
      path: "/projects/WEB/calendar",
    });
    expect(pathToRoute("/nope")).toEqual({ name: "not-found", path: "/nope" });
  });

  it("ignores query strings when parsing paths", () => {
    expect(pathToRoute("/projects/WEB/board?task=WEB-1")).toEqual({
      name: "project",
      key: "WEB",
      view: "board",
    });
  });

  it("adds search parameters, skipping empty values", () => {
    const route: Route = { name: "project", key: "WEB", view: "board" };
    expect(routeToLocation(route, { task: "WEB-12", q: "" })).toBe(
      "/projects/WEB/board?task=WEB-12",
    );
  });
});

describe("hash navigation", () => {
  it("builds hash hrefs", () => {
    expect(hashHref({ name: "project", key: "WEB", view: "board" }, { task: "WEB-3" })).toBe(
      "#/projects/WEB/board?task=WEB-3",
    );
  });

  it("parses hashes, including empty ones", () => {
    expect(parseHash("").route).toEqual({ name: "home" });
    const parsed = parseHash("#/projects/WEB/board?task=WEB-3");
    expect(parsed.route).toEqual({ name: "project", key: "WEB", view: "board" });
    expect(parsed.search.get("task")).toBe("WEB-3");
  });
});
