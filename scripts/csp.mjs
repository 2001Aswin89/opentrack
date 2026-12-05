import { createHash } from "node:crypto";

/**
 * Content security policy for the static demo (LLD-frontend 13, R14). A static site cannot use a
 * per-request nonce, so each page gets a <meta> policy listing the SHA-256 of every inline script
 * it contains (the theme bootstrap and the framework's own); any other inline script is blocked.
 */

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;

/** "sha256-…" for every inline script in the page, in order, without duplicates. */
export function inlineScriptHashes(html) {
  const hashes = new Set();
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    const body = match[1] ?? "";
    if (body.length === 0) continue;
    hashes.add(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }
  return [...hashes];
}

export function demoPolicy(scriptHashes) {
  return [
    "default-src 'self'",
    `script-src 'self' ${scriptHashes.join(" ")}`.trim(),
    // Inline style attributes come from the prerendered HTML (for example colour dots).
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

/** The page with its policy as the first element of <head>, so it applies to every script. */
export function withDemoCsp(html) {
  if (html.includes('http-equiv="Content-Security-Policy"')) return html;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${demoPolicy(inlineScriptHashes(html))}">`;
  return html.replace(/<head([^>]*)>/, `<head$1>${meta}`);
}
