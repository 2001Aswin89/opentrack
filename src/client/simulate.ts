import type { Repositories } from "./repositories";

/**
 * Development switches for the in-browser data source (LLD-frontend 3.2): `?latency=300` delays
 * every call and `?failRate=0.1` makes a share of calls fail, so loading shimmers and error
 * states can be seen and tested. Both wrap the repositories; nothing else changes.
 */

export type Simulation = { latencyMs: number; failRate: number };

export const MAX_SIMULATED_LATENCY_MS = 10_000;

/** Reads the switches from a query string; missing or invalid values mean "off". */
export function parseSimulation(search: string): Simulation {
  const params = new URLSearchParams(search);
  const latency = Number(params.get("latency"));
  const failRate = Number(params.get("failRate"));
  return {
    latencyMs: Number.isFinite(latency)
      ? Math.min(Math.max(latency, 0), MAX_SIMULATED_LATENCY_MS)
      : 0,
    failRate: Number.isFinite(failRate) ? Math.min(Math.max(failRate, 0), 1) : 0,
  };
}

export class SimulatedFailure extends Error {
  constructor() {
    super("Simulated failure (?failRate)");
    this.name = "SimulatedFailure";
  }
}

type AnyFunction = (...args: unknown[]) => Promise<unknown>;

function wrapMethods<T extends object>(
  target: T,
  run: (call: () => Promise<unknown>) => Promise<unknown>,
): T {
  const wrapped: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(target)) {
    wrapped[name] =
      typeof value === "function"
        ? (...args: unknown[]) => run(() => (value as AnyFunction)(...args))
        : value;
  }
  return wrapped as T;
}

export function withSimulation(
  repositories: Repositories,
  simulation: Simulation,
  random: () => number = Math.random,
): Repositories {
  const { latencyMs, failRate } = simulation;
  if (latencyMs === 0 && failRate === 0) return repositories;

  const run = async (call: () => Promise<unknown>) => {
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
    if (failRate > 0 && random() < failRate) throw new SimulatedFailure();
    return call();
  };
  return {
    projects: wrapMethods(repositories.projects, run),
    statuses: wrapMethods(repositories.statuses, run),
    tasks: wrapMethods(repositories.tasks, run),
    labels: wrapMethods(repositories.labels, run),
    comments: wrapMethods(repositories.comments, run),
    members: wrapMethods(repositories.members, run),
  };
}
