import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/**
 * Integration tests (`*.int.test.ts`, LLD-backend 10.4): they need a real Postgres. Global setup
 * makes a database of its own for the run (TEST_DATABASE_URL, default the one from
 * `npm run db:up`), migrates it, and drops it afterwards.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.int.test.ts"],
    globalSetup: ["src/server/data/testing/global-setup.ts"],
    // One database, and tests that change it: files run one after another.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
