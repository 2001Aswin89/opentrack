import type { NextConfig } from "next";

/**
 * OPENTRACK_DEMO=1 builds the static demo instead of the server app: a static export whose only
 * entry is src/app/page.demo.tsx with layout.demo.tsx (docs/LLD-frontend.md section 2.1).
 */
const isDemo = process.env.OPENTRACK_DEMO === "1";

const demoConfig: NextConfig = {
  output: "export",
  pageExtensions: ["demo.tsx"],
  distDir: "dist-demo",
  // Partial prerendering (part of Cache Components) is not allowed in export mode; the demo is a
  // client-side app, so it loses nothing.
  cacheComponents: false,
  partialPrefetching: false,
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
