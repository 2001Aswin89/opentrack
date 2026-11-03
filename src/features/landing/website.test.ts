import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { loadSiteSettings } from "@/server/config/site";

import { guideHref } from "./guide-markdown";
import { INSTALL_GUIDES } from "./install-guides";
import { installSteps } from "./install-steps";
import { siteLinks } from "./site-links";

/** The project website's install path (docs/TEST-PLAN.md S43-02, S43-03). */

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const links = siteLinks(loadSiteSettings({}));

describe("S43-02 the three steps use the guides' own commands", () => {
  it("writes every command exactly as an install guide does", () => {
    const guides = [
      read("docker/README.md"),
      ...INSTALL_GUIDES.map((guide) => read(guide.path)),
    ].join("\n");
    const steps = installSteps(links.clone);
    expect(steps).toHaveLength(3);
    for (const command of steps.flatMap((step) => step.commands)) {
      expect(guides, command).toContain(command);
    }
  });
});

describe("S43-03 the install page shows the guides from docker/guides", () => {
  it("lists every guide in the folder, and no others", () => {
    const files = readdirSync(join(process.cwd(), "docker", "guides")).map(
      (name) => `docker/guides/${name}`,
    );
    expect(INSTALL_GUIDES.map((guide) => guide.path).sort()).toEqual(files.sort());
  });

  it("opens links to other repository files on GitHub and leaves the rest alone", () => {
    const file = (path: string) => `https://github.com/2001Aswin89/opentrack/blob/main/${path}`;
    const guide = "docker/guides/vps.md";
    expect(guideHref("../README.md#4-upgrading", guide, file)).toBe(
      file("docker/README.md#4-upgrading"),
    );
    expect(guideHref("../README.md", guide, file)).toBe(file("docker/README.md"));
    expect(guideHref("own-computer.md", guide, file)).toBe(file("docker/guides/own-computer.md"));
    expect(guideHref("https://www.docker.com/", guide, file)).toBe("https://www.docker.com/");
    expect(guideHref("http://localhost:3000/app", guide, file)).toBe("http://localhost:3000/app");
    expect(guideHref("#4-open-it", guide, file)).toBe("#4-open-it");
  });
});
