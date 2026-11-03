import { describe, expect, it } from "vitest";

import {
  checkLicences,
  declaredLicence,
  loadPolicy,
  productionPackages,
  satisfies,
} from "./check-licences.mjs";

/** The licence check (docs/TEST-PLAN.md S38-01, S38-02). */

const policy = {
  allowed: ["MIT", "Apache-2.0", "BSD-3-Clause"],
  exceptions: { "@img/sharp-*": "libvips", geist: "fonts" },
};
const pkg = (name, licence) => ({ name, version: "1.0.0", licence });

describe("S38-01 licences are checked against the allowed list", () => {
  it("passes allowed licences and expressions with an allowed choice", () => {
    const allowed = new Set(policy.allowed);
    for (const expression of [
      "MIT",
      "Apache-2.0",
      "MIT OR GPL-3.0",
      "(GPL-2.0 OR MIT)",
      "MIT AND BSD-3-Clause",
      "Apache-2.0 WITH LLVM-exception",
      "(MIT OR GPL-3.0) AND Apache-2.0",
    ]) {
      expect(satisfies(expression, allowed), expression).toBe(true);
    }
  });

  it("fails licences that are not allowed, AND with a side that is not, and bad syntax", () => {
    const allowed = new Set(policy.allowed);
    for (const expression of [
      "GPL-3.0",
      "MIT AND GPL-3.0",
      "(MIT AND LGPL-3.0) OR AGPL-3.0",
      "SEE LICENSE IN LICENSE.md",
      "MIT OR",
      "(MIT",
    ]) {
      expect(satisfies(expression, allowed), expression).toBe(false);
    }
  });

  it("names the package, its version and its licence, and a missing licence", () => {
    expect(
      checkLicences([pkg("ok", "MIT"), pkg("copyleft", "GPL-3.0"), pkg("bare", "")], policy),
    ).toEqual([
      "copyleft@1.0.0 is under GPL-3.0, which is not on the allowed list.",
      "bare@1.0.0 declares no licence.",
    ]);
  });

  it("lets exceptions through by name or name prefix", () => {
    expect(
      checkLicences(
        [pkg("@img/sharp-linux-x64", "Apache-2.0 AND LGPL-3.0-or-later"), pkg("geist", "OFL")],
        policy,
      ),
    ).toEqual([]);
    expect(checkLicences([pkg("geist-mono", "OFL")], policy)).toHaveLength(1);
  });

  it("reads the licence from the current and the old package.json fields", () => {
    expect(declaredLicence({ license: "MIT" })).toBe("MIT");
    expect(declaredLicence({ license: { type: "ISC" } })).toBe("ISC");
    expect(declaredLicence({ licenses: [{ type: "MIT" }, "Apache-2.0"] })).toBe(
      "MIT OR Apache-2.0",
    );
    expect(declaredLicence({})).toBe("");
  });

  it("gives every exception in the project's policy a reason", () => {
    for (const [name, reason] of Object.entries(loadPolicy(process.cwd()).exceptions)) {
      expect(reason.length, name).toBeGreaterThan(10);
    }
  });
});

describe("S38-02 the project's production dependencies pass", () => {
  it("has no licence problems", { timeout: 60_000 }, () => {
    const packages = productionPackages(process.cwd());
    expect(packages.length).toBeGreaterThan(50);
    expect(checkLicences(packages, loadPolicy(process.cwd()))).toEqual([]);
  });
});
