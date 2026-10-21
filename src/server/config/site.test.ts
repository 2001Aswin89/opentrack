import { describe, expect, it } from "vitest";

import { loadSiteSettings, sitePath } from "./site";

describe("S8-12 site build settings", () => {
  it("defaults to the root of a domain, the dist-demo folder and no public address", () => {
    expect(loadSiteSettings({})).toEqual({
      basePath: "",
      siteUrl: undefined,
      distDir: "dist-demo",
      repositoryUrl: "https://github.com/2001Aswin89/opentrack",
    });
  });

  it("accepts a GitHub Pages project path and address, tidying trailing slashes", () => {
    const settings = loadSiteSettings({
      OPENTRACK_BASE_PATH: " /opentrack/ ",
      OPENTRACK_SITE_URL: "https://example.github.io/opentrack/",
      OPENTRACK_DEMO_DIST: "dist-pages",
    });
    expect(settings.basePath).toBe("/opentrack");
    expect(settings.siteUrl).toBe("https://example.github.io/opentrack");
    expect(settings.distDir).toBe("dist-pages");
    expect(sitePath(settings, "/demo/")).toBe("/opentrack/demo/");
    expect(sitePath({ basePath: "" }, "screenshots/board.png")).toBe("/screenshots/board.png");
  });

  it("treats empty variables as not set", () => {
    expect(loadSiteSettings({ OPENTRACK_BASE_PATH: "", OPENTRACK_SITE_URL: "" }).siteUrl).toBe(
      undefined,
    );
  });

  it("stops with one clear message listing every invalid value", () => {
    const load = () =>
      loadSiteSettings({
        OPENTRACK_BASE_PATH: "opentrack?x=1",
        OPENTRACK_SITE_URL: "ftp://example.com",
        OPENTRACK_DEMO_DIST: "../outside",
      });
    expect(load).toThrow(/OPENTRACK_BASE_PATH must be empty or a path such as "\/opentrack"/);
    expect(load).toThrow(/OPENTRACK_SITE_URL must be a full http or https address/);
    expect(load).toThrow(/OPENTRACK_DEMO_DIST must be a folder name inside the project/);
  });
});
