import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

/** Decision records and the architecture map (docs/TEST-PLAN.md S41-01 to S41-03). */

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");
const STATUSES = [
  "Accepted",
  "Accepted, partly built",
  "Accepted, not built yet",
  "Amended",
  "Pending",
  "Superseded",
];

/** Decisions in HLD section 17: number and title. */
function hldDecisions() {
  const hld = read("docs/HLD.md");
  const section = hld.slice(hld.indexOf("## 17."), hld.indexOf("## 18."));
  return [...section.matchAll(/^\| \[(\d{4})\]\([^)]+\) \| (.+?) \|$/gm)].map((m) => ({
    number: m[1],
    title: m[2],
  }));
}

const recordFiles = () =>
  readdirSync(join(root, "docs", "adr")).filter((name) => /^\d{4}-.+\.md$/.test(name));

/** GitHub's heading anchors: lower case, punctuation dropped, spaces to hyphens. */
function anchors(markdown) {
  return new Set(
    [...markdown.matchAll(/^#{1,6} (.+)$/gm)].map((m) =>
      m[1]
        .toLowerCase()
        .replace(/[^\p{L}\p{N} _-]/gu, "")
        .replace(/ /g, "-"),
    ),
  );
}

describe("S41-01 every decision has its record", () => {
  it("has one file per decision, with the same number and title, and no others", () => {
    const decisions = hldDecisions();
    expect(decisions.length).toBeGreaterThanOrEqual(27);
    const files = recordFiles();
    expect(files.map((name) => name.slice(0, 4)).sort()).toEqual(
      decisions.map((d) => d.number).sort(),
    );
    for (const { number, title } of decisions) {
      const file = files.find((name) => name.startsWith(`${number}-`));
      expect(read(`docs/adr/${file}`).split("\n")[0], number).toBe(`# ${number}. ${title}`);
    }
  });

  it("gives each a known status and a date, and links it from HLD section 17", () => {
    const hld = read("docs/HLD.md");
    for (const file of recordFiles()) {
      const text = read(`docs/adr/${file}`);
      const status = /^- Status: (.+)$/m.exec(text)?.[1];
      expect(STATUSES, file).toContain(status);
      expect(text, file).toMatch(/^- Date: \d{4}-\d{2}-\d{2}$/m);
      for (const heading of ["## Context", "## Decision", "## Consequences"]) {
        expect(text, file).toContain(heading);
      }
      expect(hld, file).toContain(`(adr/${file})`);
    }
  });

  it("lists every record in the index with its status", () => {
    const index = read("docs/adr/README.md");
    for (const file of recordFiles()) {
      const status = /^- Status: (.+)$/m.exec(read(`docs/adr/${file}`))?.[1];
      expect(index, file).toMatch(new RegExp(`\\]\\(${file}\\) \\| .+ \\| ${status} \\|`));
    }
  });
});

describe("S41-02 links in the records, the index and the map resolve", () => {
  const documents = [
    "docs/ARCHITECTURE.md",
    "docs/adr/README.md",
    ...recordFiles().map((name) => `docs/adr/${name}`),
  ];
  for (const document of documents) {
    it(document, () => {
      const broken = [];
      for (const [, target] of read(document).matchAll(/\]\(((?!https?:)[^)]+)\)/g)) {
        const [path, anchor] = target.split("#");
        const file = join(dirname(document), path);
        if (!existsSync(join(root, file))) broken.push(target);
        else if (anchor && !anchors(read(file)).has(anchor)) broken.push(target);
      }
      expect(broken).toEqual([]);
    });
  }
});

describe("S41-03 the map names real folders and files", () => {
  it("names only paths that exist", () => {
    const map = read("docs/ARCHITECTURE.md");
    const paths = [
      ...map.matchAll(/`((?:src|docs|docker|e2e|scripts|migrations)(?:\/[\w.[\]-]+)*)`/g),
    ].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(20);
    expect(paths.filter((path) => !existsSync(join(root, path)))).toEqual([]);
  });
});
