#!/usr/bin/env node
/**
 * Licence check (docs/TEST-PLAN.md S38-01, S38-02): every production dependency, the packages the
 * container image ships, must have a licence on the allowed list in `scripts/licences.json`, or be
 * listed there as an exception with a reason. SPDX expressions are understood: `A OR B` needs one
 * allowed side, `A AND B` needs both, `A WITH exception` counts as `A`.
 *
 * Run: `node scripts/check-licences.mjs`; `npm test` runs it too, through check-licences.test.mjs.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The licence a package.json declares, as one SPDX expression ("" when it declares none). */
export function declaredLicence(manifest) {
  const { license, licenses } = manifest;
  if (typeof license === "string") return license.trim();
  if (license && typeof license.type === "string") return license.type.trim();
  if (Array.isArray(licenses)) {
    return licenses.map((entry) => (typeof entry === "string" ? entry : entry.type)).join(" OR ");
  }
  return "";
}

/** Whether an SPDX expression is satisfied by the allowed ids. Unknown syntax is not allowed. */
export function satisfies(expression, allowed) {
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let index = 0;
  const peek = () => tokens[index];
  const next = () => tokens[index++];

  function primary() {
    const token = next();
    if (token === "(") {
      const value = or();
      if (next() !== ")") throw new Error("unbalanced");
      return value;
    }
    if (token === undefined || token === ")" || /^(AND|OR|WITH)$/i.test(token)) {
      throw new Error("unexpected");
    }
    if (peek()?.toUpperCase() === "WITH") {
      next();
      next();
    }
    return allowed.has(token.replace(/\+$/, ""));
  }
  function and() {
    let value = primary();
    while (peek()?.toUpperCase() === "AND") {
      next();
      value = primary() && value;
    }
    return value;
  }
  function or() {
    let value = and();
    while (peek()?.toUpperCase() === "OR") {
      next();
      value = and() || value;
    }
    return value;
  }

  try {
    const value = or();
    return index === tokens.length && value;
  } catch {
    return false;
  }
}

function exceptionFor(name, exceptions) {
  for (const [pattern, reason] of Object.entries(exceptions)) {
    const matches = pattern.endsWith("*")
      ? name.startsWith(pattern.slice(0, -1))
      : name === pattern;
    if (matches) return reason;
  }
  return undefined;
}

/**
 * Problems with the given packages ({ name, version, licence }) under the policy
 * ({ allowed: string[], exceptions: { name: reason } }); empty when all pass.
 */
export function checkLicences(packages, policy) {
  const allowed = new Set(policy.allowed);
  const problems = [];
  for (const { name, version, licence } of packages) {
    if (exceptionFor(name, policy.exceptions)) continue;
    if (!licence) problems.push(`${name}@${version} declares no licence.`);
    else if (!satisfies(licence, allowed)) {
      problems.push(`${name}@${version} is under ${licence}, which is not on the allowed list.`);
    }
  }
  return problems;
}

/** The installed production dependencies of the project at `root`. */
export function productionPackages(root) {
  const output = execFileSync("npm", ["ls", "--omit=dev", "--all", "--parseable"], {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32",
    maxBuffer: 64 * 1024 * 1024,
  });
  const dirs = [...new Set(output.trim().split(/\r?\n/).slice(1))];
  return dirs.map((dir) => {
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    return { name: manifest.name, version: manifest.version, licence: declaredLicence(manifest) };
  });
}

export function loadPolicy(root) {
  return JSON.parse(readFileSync(join(root, "scripts", "licences.json"), "utf8"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = process.cwd();
  const packages = productionPackages(root);
  const problems = checkLicences(packages, loadPolicy(root));
  if (problems.length > 0) {
    console.error(`Licence check failed:\n  - ${problems.join("\n  - ")}`);
    console.error("Allow the licence or add an exception with a reason in scripts/licences.json.");
    process.exit(1);
  }
  console.log(`Licence check passed: ${packages.length} production packages.`);
}
