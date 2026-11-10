#!/usr/bin/env node
/**
 * The notes for one release (docs/RELEASING.md, TEST-PLAN S62-01): its section of CHANGELOG.md,
 * printed for the release workflow to publish. It refuses a tag that does not match the version
 * in package.json, and a section still marked "not yet released", so a release cannot go out
 * with the wrong number or without its date.
 *
 *   node scripts/release-notes.mjs v0.1.0 > notes.md
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The heading's date and the text under it, for every version in the changelog. */
export function changelogSections(changelog) {
  const sections = new Map();
  let current = null;
  for (const line of changelog.split(/\r?\n/)) {
    const heading = /^## \[([^\]]+)\](?: - (.+))?$/.exec(line);
    if (heading) {
      current = { date: heading[2]?.trim() ?? "", lines: [] };
      sections.set(heading[1], current);
    } else if (/^\[[^\]]+\]: /.test(line)) {
      current = null; // the link references at the end
    } else if (current) {
      current.lines.push(line);
    }
  }
  return sections;
}

/** The notes for `tag`, or a message saying why it cannot be released. */
export function releaseNotes(tag, { changelog, packageVersion }) {
  const version = tag.replace(/^v/, "");
  if (version !== packageVersion) {
    return {
      error: `The tag ${tag} does not match the version in package.json (${packageVersion}).`,
    };
  }
  const section = changelogSections(changelog).get(version);
  if (!section) return { error: `CHANGELOG.md has no section for ${version}.` };
  if (!DATE.test(section.date)) {
    return { error: `CHANGELOG.md gives ${version} no release date (YYYY-MM-DD) yet.` };
  }
  const notes = section.lines.join("\n").trim();
  if (!notes) return { error: `CHANGELOG.md says nothing under ${version}.` };
  return { notes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tag = process.argv[2];
  if (!tag) {
    console.error("Give the tag, for example: node scripts/release-notes.mjs v0.1.0");
    process.exit(1);
  }
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
  const result = releaseNotes(tag, {
    changelog: read("CHANGELOG.md"),
    packageVersion: JSON.parse(read("package.json")).version,
  });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  process.stdout.write(`${result.notes}\n`);
}
