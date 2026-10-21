import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);
const DEMO_PORT = 4173;
const GOLDEN_PATH = /golden-path\.spec\.ts$/;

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
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Other engines run the golden path only (S7-09); Chromium runs everything.
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, testMatch: GOLDEN_PATH },
    { name: "webkit", use: { ...devices["Desktop Safari"] }, testMatch: GOLDEN_PATH },
  ],
  webServer: {
    command: `npm run build:demo && node scripts/serve-static.mjs dist-demo ${DEMO_PORT}`,
    url: `http://localhost:${DEMO_PORT}`,
    reuseExistingServer: !isCI,
    timeout: 240_000,
  },
});
