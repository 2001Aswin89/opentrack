#!/usr/bin/env node
/**
 * Serves a static build the way plain static hosts (GitHub Pages and similar) do: files only,
 * no rewrites. Like GitHub Pages, a folder address without a trailing slash is redirected to
 * one, and an unknown address gets the site's 404.html with status 404. Used to prove the demo
 * site works on such hosts, at the root of a domain or under a path such as /plotstead.
 *
 * Usage: node scripts/serve-static.mjs <directory> [port] [base path]
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";

const root = resolve(process.argv[2] ?? "dist-demo");
const port = Number(process.argv[3] ?? 4173);
const basePath = (process.argv[4] ?? "").replace(/\/+$/, "");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

if (!existsSync(root)) {
  console.error(`Nothing to serve: ${root} does not exist. Run "npm run build:demo" first.`);
  process.exit(1);
}

/** What to send for a request path: a file, a redirect, or nothing (404). */
function resolveRequest(pathname) {
  if (basePath && pathname !== basePath && !pathname.startsWith(`${basePath}/`)) return null;
  const local = pathname.slice(basePath.length) || "/";
  const target = resolve(join(root, decodeURIComponent(local)));
  if (target !== root && !target.startsWith(root + sep)) return null;
  if (existsSync(target) && statSync(target).isDirectory()) {
    if (!pathname.endsWith("/")) return { redirect: `${pathname}/` };
    const index = join(target, "index.html");
    return existsSync(index) ? { file: index } : null;
  }
  if (existsSync(target)) return { file: target };
  if (existsSync(`${target}.html`)) return { file: `${target}.html` };
  return null;
}

function send(response, status, file) {
  response.writeHead(status, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
  });
  createReadStream(file).pipe(response);
}

createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const found = resolveRequest(url.pathname);
  if (found?.redirect) {
    response.writeHead(301, { location: `${found.redirect}${url.search}` });
    response.end();
  } else if (found?.file) {
    send(response, 200, found.file);
  } else if (existsSync(join(root, "404.html"))) {
    send(response, 404, join(root, "404.html"));
  } else {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}).listen(port, () => {
  console.log(`Serving ${root} at http://localhost:${port}${basePath}/`);
});
