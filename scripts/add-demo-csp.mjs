#!/usr/bin/env node
/** Adds the content security policy to every page of the static demo build (see csp.mjs). */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

import { withDemoCsp } from "./csp.mjs";

// The same folder the build wrote to (OPENTRACK_DEMO_DIST, see src/server/config/site.ts).
const dir = process.argv[2] ?? process.env.OPENTRACK_DEMO_DIST ?? "dist-demo";

function* pages(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* pages(path);
    else if (extname(entry.name) === ".html") yield path;
  }
}

let count = 0;
for (const page of pages(dir)) {
  writeFileSync(page, withDemoCsp(readFileSync(page, "utf8")));
  count += 1;
}
console.log(`Content security policy added to ${count} demo pages.`);
