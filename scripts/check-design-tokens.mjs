#!/usr/bin/env node
/**
 * Design-token guard (test plan S0-03). Every design value lives in src/theme/tokens.css (docs/DESIGN.md
 * section 0); this script fails if one appears anywhere else in src/. To accept a deliberate
 * exception (for example an anchor id that looks like a hex colour), add the comment
 * "design-tokens: allow" on the same line.
 */
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const ROOT = process.cwd();
const SCAN_DIRS = ["src"];
const SKIP_DIRS = new Set(["node_modules", ".next"]);
const ALLOWED_FILES = new Set([join("src", "theme", "tokens.css")]);
const EXTENSIONS = new Set([".css", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const ALLOW_MARKER = "design-tokens: allow";

const RULES = [
  {
    name: "hex colour",
    pattern: /(^|[\s"'`([:,{=])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![\w-])/,
    hint: "use a variable from src/theme/tokens.css",
  },
  {
    name: "colour function",
    pattern: /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/,
    hint: "use a variable from src/theme/tokens.css",
  },
  {
    name: "named colour",
    pattern:
      /:\s*(?:white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|pink|navy|teal|maroon)\b/,
    hint: "use a variable from src/theme/tokens.css",
    cssOnly: true,
  },
  {
    name: "transition: all",
    pattern: /\btransition-all\b|transition\s*:\s*all\b/,
    hint: "list the transitioned properties (docs/DESIGN.md section 8)",
  },
  {
    name: "lucide-react import",
    pattern: /["']lucide-react["']/,
    hint: "use @phosphor-icons/react (docs/DESIGN.md section 7)",
  },
];

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(join(dir, entry.name));
    } else if (EXTENSIONS.has(extname(entry.name))) {
      yield join(dir, entry.name);
    }
  }
}

function isTestFile(path) {
  return /\.test\.[cm]?[jt]sx?$/.test(path);
}

const problems = [];

for (const dir of SCAN_DIRS) {
  for (const file of walk(join(ROOT, dir))) {
    const path = relative(ROOT, file);
    if (ALLOWED_FILES.has(path) || isTestFile(path)) continue;
    const isCss = extname(path) === ".css";
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, index) => {
      if (line.includes(ALLOW_MARKER)) return;
      for (const rule of RULES) {
        if (rule.cssOnly && !isCss) continue;
        if (rule.pattern.test(line)) {
          problems.push(`${path}:${index + 1} - ${rule.name}: ${rule.hint}`);
        }
      }
    });
  }
}

if (problems.length > 0) {
  console.error(`Design-token check failed (${problems.length}):\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("Design-token check passed: all design values come from src/theme/tokens.css.");
