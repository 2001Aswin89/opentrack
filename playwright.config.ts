import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);
const DEMO_PORT = 4173;

/** End-to-end tests run against the static demo build, served like a plain static host. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${DEMO_PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build:demo && node scripts/serve-static.mjs dist-demo ${DEMO_PORT}`,
    url: `http://localhost:${DEMO_PORT}`,
    reuseExistingServer: !isCI,
    timeout: 240_000,
  },
});
