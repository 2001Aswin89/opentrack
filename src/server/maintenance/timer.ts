import { describeRun, type MaintenanceResult } from "./runner.ts";

/**
 * Runs maintenance on a timer in every replica (LLD-backend 8). The runs themselves take the lock,
 * so replicas ticking together do the work once. A run that is still going when the next tick
 * arrives makes that tick wait, and a failed run is logged and tried again next time.
 */

export type MaintenanceTimer = {
  run: () => Promise<MaintenanceResult>;
  intervalMs: number;
  log: (line: string) => void;
  onError: (error: unknown) => void;
};

export function startMaintenanceTimer(timer: MaintenanceTimer): { stop: () => void } {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      timer.log(describeRun(await timer.run()));
    } catch (error) {
      timer.onError(error);
    } finally {
      running = false;
    }
  };
  const handle = setInterval(() => void tick(), timer.intervalMs);
  // The timer alone must not keep the process alive.
  handle.unref?.();
  return { stop: () => clearInterval(handle) };
}
