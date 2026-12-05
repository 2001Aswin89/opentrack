import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** Governance and the name policy (docs/TEST-PLAN.md S42-01, S42-02). */

const read = (path) => readFileSync(join(process.cwd(), path), "utf8");
const links = (markdown) =>
  [...markdown.matchAll(/\]\(((?!https?:)[^)#]+)(?:#[^)]*)?\)/g)].map((m) => m[1]);

describe("S42-01 GOVERNANCE.md covers how the project is run", () => {
  const text = read("GOVERNANCE.md");

  it("covers roles, decisions, joining, leaving, releases and its own changes", () => {
    for (const heading of [
      "## Roles",
      "## How decisions are made",
      "## Becoming a maintainer",
      "## Stepping down and inactivity",
      "## Releases",
      "## Changing this document",
    ]) {
      expect(text).toContain(heading);
    }
  });

  it("links the maintainers, conduct, security, contribution and name documents, which exist", () => {
    const targets = links(text);
    for (const file of [
      "MAINTAINERS.md",
      "CODE_OF_CONDUCT.md",
      "SECURITY.md",
      "CONTRIBUTING.md",
      "TRADEMARKS.md",
    ]) {
      expect(targets).toContain(file);
    }
    expect(targets.filter((target) => !existsSync(join(process.cwd(), target)))).toEqual([]);
  });
});

describe("S42-02 TRADEMARKS.md says what needs permission", () => {
  const text = read("TRADEMARKS.md");

  it("separates what anyone may do from what needs asking, and says how to ask", () => {
    for (const heading of ["## Anyone may, without asking", "## Ask first", "## How to ask"]) {
      expect(text).toContain(heading);
    }
    expect(text).toMatch(/fork needs its own name/i);
    expect(links(text).filter((target) => !existsSync(join(process.cwd(), target)))).toEqual([]);
  });

  it("is linked, with GOVERNANCE.md, from the README and the contribution guide", () => {
    for (const file of ["README.md", "CONTRIBUTING.md"]) {
      expect(links(read(file)), file).toEqual(
        expect.arrayContaining(["GOVERNANCE.md", "TRADEMARKS.md"]),
      );
    }
  });
});
