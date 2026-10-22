import type { NextConfig } from "next";

import { loadSiteSettings } from "./src/server/config/site";

/**
 * OPENTRACK_DEMO=1 builds the static demo site instead of the server app: a static export of the
 * landing page (src/app/page.demo.tsx) and the demo (src/app/demo/page.demo.tsx) with
 * layout.demo.tsx (docs/LLD-frontend.md section 2.1). Its settings: src/server/config/site.ts.
 */
const isDemo = process.env.OPENTRACK_DEMO === "1";
const site = isDemo ? loadSiteSettings() : undefined;

const demoConfig: NextConfig = {
  output: "export",
  pageExtensions: ["demo.tsx"],
  distDir: site?.distDir,
  basePath: site?.basePath,
  // Pages become folders (demo/index.html), which every static host serves.
  trailingSlash: true,
  // Partial prerendering (part of Cache Components) is not allowed in export mode; the demo is a
  // client-side app, so it loses nothing.
  cacheComponents: false,
  partialPrefetching: false,
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Automatic memoisation (docs/PERFORMANCE.md); the code follows its rules (react-hooks lint).
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isDemo ? demoConfig : {}),
};

export default nextConfig;
