import { spawnSync } from "node:child_process";

import { describe, expect, it, vi } from "vitest";

import type { MaintenanceResult } from "../maintenance/runner";

import { runCli, type CliDeps } from "./cli";

/** The admin command line (docs/TEST-PLAN.md S27-08). */

const NOW = new Date("2026-11-01T10:00:00Z");

const COUNTS = { projects: 1, statuses: 3, labels: 0, tasks: 2, taskLabels: 0, activity: 2 };

function setup(
  options: {
    env?: Record<string, string>;
    result?: MaintenanceResult;
    workspaces?: { id: string; slug: string }[];
    file?: string;
    setupToken?: string | null;
  } = {},
) {
  const rotateSetupToken = vi
    .fn()
    .mockResolvedValue(options.setupToken === undefined ? "new-token" : options.setupToken);
  const out: string[] = [];
  const err: string[] = [];
  const end = vi.fn().mockResolvedValue(undefined);
  const query = vi.fn().mockResolvedValue({
    rows: options.workspaces ?? [{ id: "ws-1", slug: "workspace" }],
  });
  const written: Record<string, string> = {};
  const exportWorkspace = vi.fn(async function* (run: { onDone?: (counts: object) => void }) {
    yield '{"schemaVersion":1';
    yield "}";
    run.onDone?.(COUNTS);
  });
  const importWorkspace = vi.fn().mockResolvedValue(COUNTS);
  const defaultWorkspace = vi.fn().mockResolvedValue("ws-default");
  const runMaintenance = vi
    .fn()
    .mockResolvedValue(options.result ?? { ran: true, counts: { "purge-deleted": 3 } });
  const deps: CliDeps = {
    env: { DATABASE_URL: "postgres://u:p@localhost:5432/db", ...options.env },
    now: () => NOW,
    log: (line) => out.push(line),
    error: (line) => err.push(line),
    createPool: () => ({ end, query }) as never,
    runMaintenance,
    exportWorkspace: exportWorkspace as never,
    importWorkspace,
    defaultWorkspace,
    rotateSetupToken,
    readFile: async (path) => {
      if (options.file === undefined) throw new Error(`ENOENT: no such file, open '${path}'`);
      return options.file;
    },
    writeFile: async (path, chunks) => {
      written[path] = "";
      for await (const chunk of chunks) written[path] += chunk;
    },
    appVersion: "0.1.0",
  };
  return {
    deps,
    out,
    err,
    end,
    runMaintenance,
    exportWorkspace,
    importWorkspace,
    defaultWorkspace,
    rotateSetupToken,
    written,
  };
}

describe("S58-08 setup:token --rotate", () => {
  it("prints a new setup token and closes the connection", async () => {
    const { deps, out, end, rotateSetupToken } = setup();
    expect(await runCli(["setup:token", "--rotate"], deps)).toBe(0);
    expect(out).toEqual(["New setup token (shown only now): new-token"]);
    expect(rotateSetupToken).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("says when SETUP_TOKEN is set, since setup asks for that one", async () => {
    const { deps, out } = setup({ env: { SETUP_TOKEN: "configured-token-123" } });
    expect(await runCli(["setup:token", "--rotate"], deps)).toBe(0);
    expect(out[0]).toMatch(/^SETUP_TOKEN is set/);
  });

  it("says there is nothing to set up once the instance is set up", async () => {
    const { deps, out } = setup({ setupToken: null });
    expect(await runCli(["setup:token", "--rotate"], deps)).toBe(0);
    expect(out).toEqual([
      "This instance is already set up; there is no setup token. Sign in instead.",
    ]);
  });

  it("needs --rotate, so a token is never replaced by accident", async () => {
    const { deps, err, rotateSetupToken } = setup();
    expect(await runCli(["setup:token"], deps)).toBe(1);
    expect(err.join("\n")).toMatch(/setup:token --rotate/);
    expect(rotateSetupToken).not.toHaveBeenCalled();
  });
});

describe("S27-08 maintenance:run", () => {
  it("runs once, prints what was done and closes the connection", async () => {
    const { deps, out, end, runMaintenance } = setup();
    expect(await runCli(["maintenance:run"], deps)).toBe(0);
    expect(out).toEqual(["Maintenance done: purge-deleted 3."]);
    expect(runMaintenance).toHaveBeenCalledTimes(1);
    expect(runMaintenance.mock.calls[0]?.[0]).toMatchObject({ only: undefined, now: deps.now });
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("limits the run to the task named with --task or --task=", async () => {
    const { deps, runMaintenance } = setup();
    expect(await runCli(["maintenance:run", "--task", "renormalise"], deps)).toBe(0);
    expect(await runCli(["maintenance:run", "--task=activity-retention"], deps)).toBe(0);
    expect(runMaintenance.mock.calls.map(([run]) => run.only)).toEqual([
      "renormalise",
      "activity-retention",
    ]);
  });

  it("reads the maintenance settings from the environment", async () => {
    const { deps, runMaintenance } = setup({ env: { SOFT_DELETE_RETENTION_DAYS: "7" } });
    await runCli(["maintenance:run"], deps);
    expect(runMaintenance.mock.calls[0]?.[0].settings.softDeleteRetentionDays).toBe(7);
  });

  it("says so, and still succeeds, when another runner had the work", async () => {
    const { deps, out } = setup({ result: { ran: false } });
    expect(await runCli(["maintenance:run"], deps)).toBe(0);
    expect(out).toEqual(["Maintenance skipped: another runner is working."]);
  });

  it("refuses a mistake with a message and a non-zero code, without running anything", async () => {
    const cases: [string[], Record<string, string>, RegExp][] = [
      [
        ["maintenance:run", "--task", "cleanup"],
        {},
        /Unknown task cleanup\. The tasks are purge-deleted/,
      ],
      [["maintenance:run", "--task"], {}, /--task needs a task name/],
      [["maintenance:run", "--task", "--task=renormalise"], {}, /--task needs a task name/],
      [["maintenance:run", "--force"], {}, /Unknown option --force/],
      [["maintenance:run"], { DATABASE_URL: "" }, /DATABASE_URL is not set/],
      [["maintenance:run"], { MAINTENANCE_INTERVAL_MIN: "0" }, /MAINTENANCE_INTERVAL_MIN/],
      [["nonsense"], {}, /Unknown command nonsense/],
    ];
    for (const [argv, env, message] of cases) {
      const { deps, err, runMaintenance } = setup({ env });
      expect(await runCli(argv, deps), argv.join(" ")).toBe(1);
      expect(err.join("\n"), argv.join(" ")).toMatch(message);
      expect(runMaintenance).not.toHaveBeenCalled();
    }
  });

  it("lists the commands without a command, and with --help", async () => {
    const none = setup();
    expect(await runCli([], none.deps)).toBe(1);
    expect(none.err.join("\n")).toContain("maintenance:run [--task <name>]");
    const help = setup();
    expect(await runCli(["--help"], help.deps)).toBe(0);
    expect(help.out.join("\n")).toContain("maintenance:run [--task <name>]");
  });

  it("closes the connection and reports the failure when the run fails", async () => {
    const { deps, err, end, runMaintenance } = setup();
    runMaintenance.mockRejectedValue(new Error("the database went away"));
    expect(await runCli(["maintenance:run"], deps)).toBe(1);
    expect(err).toEqual(["the database went away"]);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("starts under plain Node, with no loader or path aliases", () => {
    const run = (...args: string[]) =>
      spawnSync(
        process.execPath,
        [
          "--experimental-strip-types",
          "--no-warnings=ExperimentalWarning",
          "scripts/cli.mts",
          ...args,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      );
    const help = run("--help");
    expect(help.stderr).toBe("");
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("maintenance:run [--task <name>]");
    const unknown = run("nonsense");
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain("Unknown command nonsense.");
  }, 30_000);
});

describe("S29-08 workspace:export and workspace:import", () => {
  it("exports the only workspace to the named file and says what it wrote", async () => {
    const { deps, out, written, exportWorkspace, end } = setup();
    expect(await runCli(["workspace:export", "--file", "backup.json"], deps)).toBe(0);
    expect(written["backup.json"]).toBe('{"schemaVersion":1}');
    expect(exportWorkspace.mock.calls[0]?.[0]).toMatchObject({
      workspaceId: "ws-1",
      appVersion: "0.1.0",
    });
    expect(out).toEqual([
      "Exported to backup.json: projects 1, statuses 3, labels 0, tasks 2, taskLabels 0, activity 2.",
    ]);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("picks the workspace by id or slug, and asks for one when there are several", async () => {
    const workspaces = [
      { id: "ws-1", slug: "studio" },
      { id: "ws-2", slug: "home" },
    ];
    const named = setup({ workspaces });
    expect(
      await runCli(["workspace:export", "--file=a.json", "--workspace", "home"], named.deps),
    ).toBe(0);
    expect(named.exportWorkspace.mock.calls[0]?.[0]).toMatchObject({ workspaceId: "ws-2" });

    const unnamed = setup({ workspaces });
    expect(await runCli(["workspace:export", "--file", "a.json"], unnamed.deps)).toBe(1);
    expect(unnamed.err[0]).toBe(
      "There are 2 workspaces; name one with --workspace (studio, home).",
    );

    const missing = setup({ workspaces });
    expect(
      await runCli(["workspace:export", "--file", "a.json", "--workspace", "x"], missing.deps),
    ).toBe(1);
    expect(missing.err[0]).toBe("No workspace x.");
  });

  it("imports a file into the app's workspace, or the one named", async () => {
    const file = JSON.stringify({ schemaVersion: 1 });
    const plain = setup({ file });
    expect(await runCli(["workspace:import", "--file", "backup.json"], plain.deps)).toBe(0);
    expect(plain.importWorkspace.mock.calls[0]?.[0]).toMatchObject({
      workspaceId: "ws-default",
      document: { schemaVersion: 1 },
    });
    expect(plain.out[0]).toMatch(/^Imported backup.json: projects 1/);

    const named = setup({ file });
    await runCli(["workspace:import", "--file", "b.json", "--workspace", "ws-1"], named.deps);
    expect(named.importWorkspace.mock.calls[0]?.[0]).toMatchObject({ workspaceId: "ws-1" });
    expect(named.defaultWorkspace).not.toHaveBeenCalled();
  });

  it("refuses a missing file option, an unreadable file or one that is not JSON", async () => {
    const cases: [string[], string | undefined, RegExp][] = [
      [["workspace:export"], undefined, /--file is required/],
      [["workspace:import"], undefined, /--file is required/],
      [["workspace:import", "--file"], undefined, /--file needs a file path/],
      [["workspace:import", "--file", "gone.json"], undefined, /Could not read gone.json: ENOENT/],
      [["workspace:import", "--file", "bad.json"], "{not json", /Could not read bad.json/],
    ];
    for (const [argv, file, message] of cases) {
      const { deps, err, importWorkspace, exportWorkspace } = setup({ file });
      expect(await runCli(argv, deps), argv.join(" ")).toBe(1);
      expect(err.join("\n"), argv.join(" ")).toMatch(message);
      expect(importWorkspace).not.toHaveBeenCalled();
      expect(exportWorkspace).not.toHaveBeenCalled();
    }
  });

  it("reports an import that failed, with a non-zero code", async () => {
    const { deps, err, importWorkspace, end } = setup({ file: "{}" });
    importWorkspace.mockRejectedValue(new Error("The workspace already has projects or labels"));
    expect(await runCli(["workspace:import", "--file", "x.json"], deps)).toBe(1);
    expect(err[0]).toMatch(/already has projects/);
    expect(end).toHaveBeenCalledTimes(1);
  });
});
