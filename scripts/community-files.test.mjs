import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** Update pull requests and contribution templates (docs/TEST-PLAN.md S40-01 to S40-03). */

const read = (path) => readFileSync(join(process.cwd(), path), "utf8");

/** The `- package-ecosystem:` blocks of dependabot.yml, by ecosystem. */
function updateBlocks() {
  const blocks = {};
  for (const block of read(".github/dependabot.yml")
    .split(/\n {2}- package-ecosystem: /)
    .slice(1)) {
    blocks[block.split("\n")[0].trim()] = block;
  }
  return blocks;
}

describe("S40-01 Dependabot proposes updates weekly", () => {
  it("covers npm, GitHub Actions and the base image, weekly, with Conventional Commit titles", () => {
    const blocks = updateBlocks();
    expect(Object.keys(blocks).sort()).toEqual(["docker", "github-actions", "npm"]);
    for (const [ecosystem, block] of Object.entries(blocks)) {
      expect(block, ecosystem).toMatch(/interval: weekly/);
      expect(block, ecosystem).toMatch(/prefix: (?:chore|ci)\(/);
      expect(block, ecosystem).toMatch(/directory: \/\n/);
    }
  });

  it("groups minor and patch npm updates and leaves majors on their own", () => {
    const npm = updateBlocks().npm;
    expect(npm).toMatch(/groups:\n\s+minor-and-patch:\n\s+update-types: \[minor, patch\]/);
    expect(npm).not.toMatch(/major/);
  });

  it("does not propose a new Node.js major for the image", () => {
    expect(updateBlocks().docker).toMatch(
      /dependency-name: node\n\s+update-types: \[version-update:semver-major\]/,
    );
  });
});

describe("S40-02 issues ask for what a maintainer needs", () => {
  it("asks a bug report for the version, the setup, the steps and both outcomes", () => {
    const bug = read(".github/ISSUE_TEMPLATE/bug_report.yml");
    for (const id of ["version", "setup", "steps", "expected", "actual"]) {
      expect(bug, id).toMatch(new RegExp(`id: ${id}\\n(?:.*\\n)*?\\s+required: true`));
    }
    for (const setup of ["demo", "Docker Compose", "Without Docker"]) expect(bug).toContain(setup);
    expect(bug).toContain("SECURITY.md");
  });

  it("asks a feature request for the problem first", () => {
    const feature = read(".github/ISSUE_TEMPLATE/feature_request.yml");
    expect(feature.indexOf("id: problem")).toBeGreaterThan(-1);
    expect(feature.indexOf("id: problem")).toBeLessThan(feature.indexOf("id: idea"));
  });

  it("turns blank issues off and sends security reports to the policy", () => {
    const config = read(".github/ISSUE_TEMPLATE/config.yml");
    expect(config).toMatch(/blank_issues_enabled: false/);
    expect(config).toMatch(/SECURITY\.md/);
  });
});

describe("S40-03 the pull request template matches the gates", () => {
  it("lists every command AGENTS.md requires before finishing, the DCO and scenario IDs", () => {
    const agents = read("AGENTS.md");
    const line = agents.split(/\r?\n/).find((l) => l.startsWith("- Before finishing"));
    const commands = [...(line ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    expect(commands.length).toBeGreaterThanOrEqual(4);
    const template = read(".github/pull_request_template.md");
    for (const command of commands) expect(template, command).toContain(`\`${command}\``);
    expect(template).toMatch(/signed off.*DCO/i);
    expect(template).toMatch(/scenario IDs/i);
  });
});
