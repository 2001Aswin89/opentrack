import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { changelogSections, releaseNotes } from "./release-notes.mjs";

/** Release v0.1 (docs/TEST-PLAN.md S62-01 to S62-03). */

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");
const packageVersion = JSON.parse(read("package.json")).version;

const changelog = (date) =>
  [
    "# Changelog",
    "",
    "## [Unreleased]",
    "",
    `## [0.2.0]${date ? ` - ${date}` : ""}`,
    "",
    "### Added",
    "",
    "- Something new.",
    "",
    "## [0.1.0] - 2026-11-10",
    "",
    "- The first release.",
    "",
    "[0.2.0]: https://example.org/v0.2.0",
  ].join("\n");

describe("S62-01 a release's notes are its changelog section", () => {
  it("prints the section for the tag, without its heading or the links", () => {
    expect(
      releaseNotes("v0.2.0", { changelog: changelog("2026-12-01"), packageVersion: "0.2.0" }),
    ).toEqual({ notes: "### Added\n\n- Something new." });
  });

  it("refuses a tag that is not package.json's version", () => {
    expect(
      releaseNotes("v0.2.1", { changelog: changelog("2026-12-01"), packageVersion: "0.2.0" }).error,
    ).toMatch(/does not match the version in package\.json \(0\.2\.0\)/);
  });

  it("refuses a section without its date, or one that is missing", () => {
    expect(
      releaseNotes("v0.2.0", { changelog: changelog("not yet released"), packageVersion: "0.2.0" })
        .error,
    ).toMatch(/no release date/);
    expect(
      releaseNotes("v0.3.0", { changelog: changelog("2026-12-01"), packageVersion: "0.3.0" }).error,
    ).toMatch(/no section for 0\.3\.0/);
  });

  it("the changelog has a section for package.json's version, and the workflow publishes it", () => {
    const section = changelogSections(read("CHANGELOG.md")).get(packageVersion);
    expect(section, `CHANGELOG.md needs a section for ${packageVersion}`).toBeDefined();
    expect(section.lines.join("\n").trim()).not.toBe("");
    const workflow = read(".github/workflows/release.yml");
    expect(workflow).toMatch(/node scripts\/release-notes\.mjs/);
    expect(workflow).toMatch(/gh release create/);
  });
});

describe("S62-02 the release steps name real commands and files", () => {
  const text = read("docs/RELEASING.md");
  const scripts = JSON.parse(read("package.json")).scripts;

  it("every npm script and repository file it names exists", () => {
    const missing = [...text.matchAll(/npm run ([a-z][\w:-]*)/g)]
      .map((m) => m[1])
      .filter((name) => !scripts[name]);
    for (const [, path] of text.matchAll(/`((?:docker|scripts|src|docs|\.github)\/[\w./-]+)`/g)) {
      try {
        readFileSync(join(root, path));
      } catch {
        missing.push(path);
      }
    }
    expect(missing).toEqual([]);
  });

  it("runs every gate AGENTS.md asks for before the tag", () => {
    for (const gate of [
      "npm run check",
      "npm run build",
      "npm run build:demo",
      "npx playwright test",
      "npm run test:int",
      "npm run test:server",
      "npm run release:check",
    ]) {
      expect(text, gate).toContain(gate);
    }
  });
});

describe("S62-03 the Render blueprint sets only what the app reads", () => {
  const blueprint = read("render.yaml");
  const keys = [...blueprint.matchAll(/- key: ([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]);
  const documented = new Set(
    [...read("docker/README.md").matchAll(/^\|\s*`([A-Z][A-Z0-9_]+)`/gm)].map((m) => m[1]),
  );

  it("names settings from the settings reference, with the database and the setup token", () => {
    expect(keys.filter((key) => !documented.has(key))).toEqual([]);
    expect(keys).toEqual(expect.arrayContaining(["DATABASE_URL", "SETUP_TOKEN", "TRUST_PROXY"]));
  });

  it("checks the app's health address, on the port the image listens on", () => {
    expect(blueprint).toMatch(/healthCheckPath: \/api\/v1\/healthz/);
    expect(read("src/server/http/api.ts")).toMatch(/"\/healthz"/);
    expect(read("Dockerfile")).toMatch(/EXPOSE 3000/);
    expect(blueprint).toMatch(/- key: PORT\n\s+value: "3000"/);
  });

  it("uses the Postgres major version the Compose file runs", () => {
    const compose = /image: postgres:(\d+)/.exec(read("docker/docker-compose.yml"))[1];
    expect(blueprint).toMatch(new RegExp(`postgresMajorVersion: "${compose}"`));
  });
});
