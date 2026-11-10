import { afterEach, describe, expect, it, vi } from "vitest";

import { setupLocal } from "./local/testing";
import { parseSimulation, SimulatedFailure, withSimulation } from "./simulate";

describe("L-10 simulation switches", () => {
  afterEach(() => vi.useRealTimers());

  it("reads latency and fail rate, clamping and ignoring bad values", () => {
    expect(parseSimulation("?latency=300&failRate=0.25")).toEqual({
      latencyMs: 300,
      failRate: 0.25,
    });
    expect(parseSimulation("?latency=-5&failRate=7")).toEqual({ latencyMs: 0, failRate: 1 });
    expect(parseSimulation("?latency=abc")).toEqual({ latencyMs: 0, failRate: 0 });
    expect(parseSimulation("")).toEqual({ latencyMs: 0, failRate: 0 });
  });

  it("returns the repositories untouched when both switches are off", () => {
    const local = setupLocal();
    const repositories = {
      projects: local.projects,
      statuses: local.statuses,
      tasks: local.tasks,
      labels: local.labels,
      comments: local.comments,
      members: local.members,
    };
    expect(withSimulation(repositories, { latencyMs: 0, failRate: 0 })).toBe(repositories);
  });

  it("delays every call by the latency", async () => {
    vi.useFakeTimers();
    const local = setupLocal();
    const slow = withSimulation(local, { latencyMs: 300, failRate: 0 });
    let done = false;
    const call = slow.projects.list().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(299);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await call;
    expect(done).toBe(true);
  });

  it("fails calls at the given rate, without running them", async () => {
    const local = setupLocal();
    const failing = withSimulation(local, { latencyMs: 0, failRate: 0.5 }, () => 0.4);
    await expect(failing.projects.create({ name: "Website" })).rejects.toBeInstanceOf(
      SimulatedFailure,
    );
    expect((await local.projects.list()).data).toEqual([]);
    const lucky = withSimulation(local, { latencyMs: 0, failRate: 0.5 }, () => 0.6);
    await expect(lucky.projects.create({ name: "Website" })).resolves.toMatchObject({ key: "WEB" });
  });
});
