import { newId } from "@/shared/ids";
import { t } from "@/lib/i18n";

import pkg from "../../package.json";

import { sessionAuthenticator } from "./auth/authenticate";
import { announceSetupToken } from "./auth/announce";
import { loadDatabaseSettings } from "./config/database";
import { loadMaintenanceSettings } from "./config/maintenance";
import { loadRateLimitSettings } from "./config/rate-limits";
import { loadServerSettings } from "./config/server";
import { createPool, type Pool } from "./data/client";
import { createApi } from "./http/api";
import { createTokenBucketLimiter } from "./http/rate-limit";
import { runMaintenance } from "./maintenance/runner";
import { startMaintenanceTimer } from "./maintenance/timer";

/**
 * The composition root (LLD-backend 1.3): reads the settings once, makes the pool and the API,
 * and keeps them for the life of the process. In development, hot reload would otherwise open a
 * new pool on every edit, so they are kept on `globalThis`.
 */

const RATE_LIMIT_MAX_KEYS = 50_000;
const RATE_LIMIT_IDLE_MS = 15 * 60_000;

type Running = { pool: Pool; handle: (request: Request) => Promise<Response> };
const store = globalThis as typeof globalThis & { __opentrack?: Running };

function start(): Running {
  const database = loadDatabaseSettings();
  const server = loadServerSettings();
  const rateLimits = loadRateLimitSettings();
  const maintenance = loadMaintenanceSettings();
  const pool = createPool(database);
  if (maintenance.enabled) {
    startMaintenanceTimer({
      run: () => runMaintenance({ pool, settings: maintenance, now: () => new Date() }),
      intervalMs: maintenance.intervalMinutes * 60_000,
      log: (line) => console.log(line),
      onError: (error) => console.error("Maintenance failed:", error),
    });
  }
  // However the server was started, a new instance's setup token is printed once (S58-03).
  void announceSetupToken(pool, { configured: server.setupToken, log: console.log }).catch(
    (error: unknown) => console.error("Could not prepare first-run setup:", error),
  );
  const now = () => new Date();
  const handle = createApi({
    pool,
    authenticate: sessionAuthenticator({ pool, now }),
    setupToken: server.setupToken,
    inviteTtlHours: server.inviteTtlHours,
    now,
    newId,
    translate: t,
    trustProxy: server.trustProxy,
    rateLimits,
    rateLimiter: createTokenBucketLimiter({
      now: Date.now,
      maxKeys: RATE_LIMIT_MAX_KEYS,
      idleMs: RATE_LIMIT_IDLE_MS,
    }),
    version: pkg.version,
    onError: (error, requestId) => console.error(`[${requestId}]`, error),
  });
  return { pool, handle };
}

/** Answers an API request; a missing or malformed setting is a clear 503, not a crash. */
export async function handleApi(request: Request): Promise<Response> {
  try {
    store.__opentrack ??= start();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return new Response(
      JSON.stringify({
        code: "internal_error",
        title: "The server is not configured",
        detail: reason,
      }),
      {
        status: 503,
        headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
      },
    );
  }
  return store.__opentrack.handle(request);
}
