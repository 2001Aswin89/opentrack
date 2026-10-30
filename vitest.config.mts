import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // Component tests (*.test.tsx) declare "// @vitest-environment jsdom" at the top.
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.mjs"],
    // Integration tests need Postgres: `npm run test:int` (vitest.int.config.mts).
    exclude: ["**/node_modules/**", "src/**/*.int.test.ts"],
  },
});
