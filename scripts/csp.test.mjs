import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { demoPolicy, inlineScriptHashes, withDemoCsp } from "./csp.mjs";

const sha = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;

describe("S7-06 demo content security policy", () => {
  const page =
    '<html><head><title>Demo</title><script>theme()</script><script src="/_next/a.js"></script></head>' +
    "<body><script>self.__next_f.push(1)</script><script></script></body></html>";

  it("hashes every inline script and skips external and empty ones", () => {
    expect(inlineScriptHashes(page)).toEqual([sha("theme()"), sha("self.__next_f.push(1)")]);
  });

  it("allows only those scripts, from this site, and no plugins", () => {
    const policy = demoPolicy([sha("theme()")]);
    expect(policy).toContain(`script-src 'self' ${sha("theme()")}`);
    expect(policy).not.toContain("unsafe-eval");
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(policy).toContain("object-src 'none'");
  });

  it("puts the policy first in <head>, once", () => {
    const secured = withDemoCsp(page);
    expect(secured.indexOf("Content-Security-Policy")).toBeLessThan(secured.indexOf("<title>"));
    expect(withDemoCsp(secured)).toBe(secured);
  });
});
