import { describe, expect, it } from "vitest";

import { loadSiteSettings, sitePath } from "./site";

describe("S8-12 site build settings", () => {
  it("defaults to the root of a domain, the dist-demo folder and no public address", () => {
    expect(loadSiteSettings({})).toEqual({
      basePath: "",
      siteUrl: undefined,
      distDir: "dist-demo",
      repositoryUrl: "https://github.com/2001Aswin89/plotstead",
    });
  });

  it("accepts a GitHub Pages project path and address, tidying trailing slashes", () => {
    const settings = loadSiteSettings({
      PLOTSTEAD_BASE_PATH: " /plotstead/ ",
      PLOTSTEAD_SITE_URL: "https://example.github.io/plotstead/",
      PLOTSTEAD_DEMO_DIST: "dist-pages",
    });
    expect(settings.basePath).toBe("/plotstead");
    expect(settings.siteUrl).toBe("https://example.github.io/plotstead");
    expect(settings.distDir).toBe("dist-pages");
    expect(sitePath(settings, "/demo/")).toBe("/plotstead/demo/");
    expect(sitePath({ basePath: "" }, "screenshots/board.png")).toBe("/screenshots/board.png");
  });

  it("treats empty variables as not set", () => {
    expect(loadSiteSettings({ PLOTSTEAD_BASE_PATH: "", PLOTSTEAD_SITE_URL: "" }).siteUrl).toBe(
      undefined,
    );
  });

  it("stops with one clear message listing every invalid value", () => {
    const load = () =>
      loadSiteSettings({
        PLOTSTEAD_BASE_PATH: "plotstead?x=1",
        PLOTSTEAD_SITE_URL: "ftp://example.com",
        PLOTSTEAD_DEMO_DIST: "../outside",
      });
    expect(load).toThrow(/PLOTSTEAD_BASE_PATH must be empty or a path such as "\/plotstead"/);
    expect(load).toThrow(/PLOTSTEAD_SITE_URL must be a full http or https address/);
    expect(load).toThrow(/PLOTSTEAD_DEMO_DIST must be a folder name inside the project/);
  });
});
