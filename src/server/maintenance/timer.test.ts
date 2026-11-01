import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MaintenanceResult } from "./runner";
import { startMaintenanceTimer } from "./timer";

/** The maintenance timer (docs/TEST-PLAN.md S27-07). */

const INTERVAL = 60_000;
const DONE: MaintenanceResult = { ran: true, counts: { "purge-deleted": 2 } };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function start(run: () => Promise<MaintenanceResult>) {
  const log = vi.fn();
  const onError = vi.fn();
  const timer = startMaintenanceTimer({ run, intervalMs: INTERVAL, log, onError });
  return { timer, log, onError };
}

describe("S27-07 the maintenance timer", () => {
  it("runs at its interval and logs a summary line each time", async () => {
    const run = vi.fn().mockResolvedValue(DONE);
    const { timer, log } = start(run);
    await vi.advanceTimersByTimeAsync(INTERVAL - 1);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("Maintenance done: purge-deleted 2.");
    await vi.advanceTimersByTimeAsync(INTERVAL);
    expect(run).toHaveBeenCalledTimes(2);
    timer.stop();
  });

  it("says when another runner had the work", async () => {
    const { timer, log } = start(() => Promise.resolve({ ran: false }));
    await vi.advanceTimersByTimeAsync(INTERVAL);
    expect(log).toHaveBeenCalledWith("Maintenance skipped: another runner is working.");
    timer.stop();
  });

  it("does not start a run while one is still going", async () => {
    let finish: (result: MaintenanceResult) => void = () => undefined;
    const run = vi.fn(() => new Promise<MaintenanceResult>((resolve) => (finish = resolve)));
    const { timer } = start(run);
    await vi.advanceTimersByTimeAsync(INTERVAL * 3);
    expect(run).toHaveBeenCalledTimes(1);
    finish(DONE);
    await vi.advanceTimersByTimeAsync(INTERVAL);
    expect(run).toHaveBeenCalledTimes(2);
    timer.stop();
  });

  it("reports a failed run and tries again at the next tick", async () => {
    const failure = new Error("the database went away");
    const run = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(DONE);
    const { timer, log, onError } = start(run);
    await vi.advanceTimersByTimeAsync(INTERVAL);
    expect(onError).toHaveBeenCalledWith(failure);
    expect(log).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(INTERVAL);
    expect(run).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledTimes(1);
    timer.stop();
  });

  it("stops when told", async () => {
    const run = vi.fn().mockResolvedValue(DONE);
    const { timer } = start(run);
    timer.stop();
    await vi.advanceTimersByTimeAsync(INTERVAL * 5);
    expect(run).not.toHaveBeenCalled();
  });
});
