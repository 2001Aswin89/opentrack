import type { Pool } from "../data/client";

import { ensureSetupToken } from "./setup-token.ts";

/**
 * Prints a new instance's setup token once, with where to use it (TEST-PLAN S58-03). Called at
 * container start and when the server first answers, whichever comes first; the token is made
 * once, so it is printed once, by one replica.
 *
 * This file imports no path aliases (the start script uses it).
 */
export async function announceSetupToken(
  pool: Pool,
  options: { configured?: string; log: (line: string) => void },
): Promise<void> {
  const token = await ensureSetupToken(pool, { configured: options.configured });
  if (!token) return;
  for (const line of [
    "",
    "Plotstead needs to be set up. Open /app on this server and enter this setup token:",
    "",
    `    ${token}`,
    "",
    "It is shown only this once. Lost it? Make a new one with the admin command",
    "setup:token --rotate (with Docker Compose: docker compose exec app node",
    "--experimental-strip-types scripts/cli.mts setup:token --rotate).",
    "",
  ]) {
    options.log(line);
  }
}
