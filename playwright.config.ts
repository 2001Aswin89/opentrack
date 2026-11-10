import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);
const DEMO_PORT = 4173;
const GOLDEN_PATH = /golden-path\.spec\.ts$/;
/** Timing checks run only when asked (npm run test:perf, docs/PERFORMANCE.md). */
const PERFORMANCE = /performance\.spec\.ts$/;
const measurePerformance = Boolean(process.env.OPENTRACK_PERF);
/** The app on the server, with its database: opt-in (npm run test:server), needs Postgres. */
const SERVER_APP = /server-app\.spec\.ts$/;
const testServerApp = Boolean(process.env.OPENTRACK_SERVER_E2E);
const SERVER_PORT = 3400;
/**
 * The tests build the site under a path, as GitHub Pages serves a project site
 * (https://<owner>.github.io/<repository>/), so every test also proves the base path works (S8-05).
 * The build goes to its own folder; `npm run build:demo` (no base path) is left alone.
 */
const BASE_PATH = "/opentrack";
const SITE_URL = `http://localhost:${DEMO_PORT}${BASE_PATH}`;

/** End-to-end tests run against the static demo site, served like a plain static host. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? "github" : "list",
  use: {
    // Tests open demo pages relative to this ("./#/settings"); landing tests use "../".
    baseURL: `${SITE_URL}/demo/`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: [PERFORMANCE, SERVER_APP],
    },
    // Other engines run the golden path only (S7-09); Chromium runs everything.
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, testMatch: GOLDEN_PATH },
    { name: "webkit", use: { ...devices["Desktop Safari"] }, testMatch: GOLDEN_PATH },
    ...(testServerApp
      ? [
          {
            name: "server",
            use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${SERVER_PORT}` },
            testMatch: SERVER_APP,
          },
        ]
      : []),
    ...(measurePerformance
      ? [{ name: "performance", use: { ...devices["Desktop Chrome"] }, testMatch: PERFORMANCE }]
      : []),
  ],
  webServer: [
    {
      command: `npm run build:demo && node scripts/serve-static.mjs dist-e2e ${DEMO_PORT} ${BASE_PATH}`,
      env: {
        OPENTRACK_BASE_PATH: BASE_PATH,
        OPENTRACK_SITE_URL: SITE_URL,
        OPENTRACK_DEMO_DIST: "dist-e2e",
      },
      url: `${SITE_URL}/`,
      reuseExistingServer: !isCI,
      timeout: 240_000,
    },
    ...(testServerApp
      ? [
          {
            // The built app and a fresh database (scripts/serve-e2e-server.mts).
            // OPENTRACK_SERVER_E2E_PREBUILT=1 uses the build already in .next, for machines that
            // cannot build while the database runs.
            command: `${process.env.OPENTRACK_SERVER_E2E_PREBUILT === "1" ? "" : "npm run build && "}node --experimental-strip-types --no-warnings=ExperimentalWarning scripts/serve-e2e-server.mts`,
            env: { SERVER_E2E_PORT: String(SERVER_PORT) },
            url: `http://localhost:${SERVER_PORT}/api/v1/healthz`,
            reuseExistingServer: false,
            timeout: 300_000,
          },
        ]
      : []),
  ],
});
