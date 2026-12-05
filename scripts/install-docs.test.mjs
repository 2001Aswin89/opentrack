import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

/** The install guides stay true to the code (docs/TEST-PLAN.md S39-01 to S39-03). */

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");
const readme = "docker/README.md";
const guides = [
  readme,
  ...readdirSync(join(root, "docker", "guides")).map((name) => `docker/guides/${name}`),
];

/** The settings named in the first column of the table that follows `heading`. */
function tableSettings(markdown, heading) {
  const start = markdown.indexOf(heading);
  const rows = markdown.slice(start).split(/\r?\n/).slice(1);
  const names = [];
  let inTable = false;
  for (const row of rows) {
    if (row.startsWith("|")) {
      inTable = true;
      const match = /^\|\s*`([A-Z][A-Z0-9_]+)`/.exec(row);
      if (match) names.push(match[1]);
    } else if (inTable) break;
  }
  return names.sort();
}

/** Setting names the server's config modules read: upper-case names that are not constants. */
function serverSettings() {
  const dir = join(root, "src", "server", "config");
  const names = new Set();
  for (const file of readdirSync(dir).filter((f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f))) {
    // site.ts holds the demo's build settings, which the server never reads.
    if (file === "site.ts") continue;
    const source = readFileSync(join(dir, file), "utf8");
    const constants = new Set(
      [...source.matchAll(/\bconst ([A-Z][A-Z0-9_]+)\b/g)].map((m) => m[1]),
    );
    for (const [name] of source.matchAll(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g)) {
      if (!constants.has(name)) names.add(name);
    }
  }
  // Read by the Next.js server itself.
  names.add("PORT");
  return [...names].sort();
}

describe("S39-01 the settings tables match what is read", () => {
  it("lists every setting the server reads, and no other", () => {
    expect(tableSettings(read(readme), "| Setting |")).toEqual(serverSettings());
  });

  it("lists every variable the compose file reads, apart from the app's own settings", () => {
    const compose = read("docker/docker-compose.yml");
    const used = new Set([...compose.matchAll(/\$\{([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]));
    const appSettings = new Set(serverSettings());
    const composeOnly = [...used].filter((name) => !appSettings.has(name)).sort();
    expect(tableSettings(read(readme), "| Compose setting |")).toEqual(composeOnly);
  });

  it("hands every setting in docker/.env to the app", () => {
    expect(read("docker/docker-compose.yml")).toMatch(
      /\n {2}app:\n(?: {4}.*\n)*? {4}env_file: \.env\n/,
    );
  });
});

describe("S39-02 what the guides mention exists", () => {
  const scripts = JSON.parse(read("package.json")).scripts;

  // The repository's README carries the short version of the install steps too.
  for (const guide of [...guides, "README.md"]) {
    it(`${guide}: files, folders, links and npm scripts`, () => {
      const text = read(guide);
      const missing = [];
      for (const [, name] of text.matchAll(/npm run ([a-z][\w:-]*)/g)) {
        if (!scripts[name]) missing.push(`npm run ${name}`);
      }
      const paths = [
        ...[...text.matchAll(/`((?:docker|scripts|src|docs|migrations)\/[\w./-]+)`/g)].map(
          (m) => m[1],
        ),
        ...[...text.matchAll(/\]\(((?!https?:)[^)#]+)(?:#[^)]*)?\)/g)].map((m) => m[1]),
      ];
      // A file the reader makes from a committed example (docker/.env from .env.example) counts
      // as existing; the file itself is git-ignored, so a fresh checkout never has it.
      const exists = (path) => existsSync(path) || existsSync(`${path}.example`);
      for (const path of paths) {
        const fromRoot = join(root, path);
        const fromGuide = join(root, dirname(guide), path);
        if (!exists(fromRoot) && !exists(fromGuide)) missing.push(path);
      }
      expect(missing).toEqual([]);
    });
  }
});

describe("S39-03 each guide explains the first sign-in before its first command", () => {
  for (const guide of guides) {
    it(`${guide}: the setup token, and that APP_BIND keeps it private`, () => {
      const text = read(guide);
      const note = text.indexOf("Your first sign-in.");
      // A guide with no commands at all (Render) still explains it first.
      const command = text.indexOf("```bash");
      const firstCommand = command === -1 ? text.length : command;
      expect(note).toBeGreaterThan(-1);
      expect(note).toBeLessThan(firstCommand);
      expect(text.slice(note, firstCommand)).toMatch(/setup token/);
      expect(text.slice(note, firstCommand)).toMatch(/APP_BIND/);
    });
  }
});

describe("S58-11 the documentation describes sign-in", () => {
  const docs = ["README.md", "docker/README.md", ...guides];
  for (const doc of docs) {
    it(`${doc}: no warning that sign-in is missing, and the setup token is explained`, () => {
      const text = read(doc);
      expect(text).not.toMatch(/no sign-in yet|until sign-in|without sign-in/i);
      expect(text).toMatch(/setup token/);
    });
  }

  it("says how to make a new setup token", () => {
    expect(read("docker/README.md")).toMatch(/setup:token --rotate/);
  });
});
