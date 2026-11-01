import { loadDatabaseSettings, type DatabaseSettings } from "../config/database.ts";
import { loadMaintenanceSettings } from "../config/maintenance.ts";
import type { Pool } from "../data/client";
import { describeRun, type MaintenanceResult, type MaintenanceRun } from "../maintenance/runner.ts";
import { isTaskName, TASK_NAMES, type TaskName } from "../maintenance/tasks.ts";

/**
 * The admin command line (LLD-backend 12): `npm run cli -- <command>`. This file holds the
 * commands and their checks; scripts/cli.mts gives it the real database, clock and console. It
 * imports no path aliases, because it runs under plain Node.
 */

export type CliDeps = {
  env: Record<string, string | undefined>;
  now: () => Date;
  log: (line: string) => void;
  error: (line: string) => void;
  createPool: (settings: DatabaseSettings) => Pool;
  runMaintenance: (run: MaintenanceRun) => Promise<MaintenanceResult>;
};

type Command = {
  usage: string;
  summary: string;
  run: (args: string[], deps: CliDeps) => Promise<number>;
};

/** A mistake in what was typed: said plainly, with the exit code 1, and no stack trace. */
class UsageError extends Error {}

/** `--task <name>` or `--task=<name>`; nothing else is accepted. */
function readTask(args: string[]): TaskName | undefined {
  let task: string | undefined;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";
    if (arg === "--task") {
      task = args[(i += 1)];
      if (task === undefined || task.startsWith("--")) {
        throw new UsageError("--task needs a task name.");
      }
    } else if (arg.startsWith("--task=")) {
      task = arg.slice("--task=".length);
    } else {
      throw new UsageError(`Unknown option ${arg}.`);
    }
  }
  if (task === undefined) return undefined;
  if (!isTaskName(task)) {
    throw new UsageError(`Unknown task ${task}. The tasks are ${TASK_NAMES.join(", ")}.`);
  }
  return task;
}

const maintenanceRun: Command = {
  usage: "maintenance:run [--task <name>]",
  summary: `Runs maintenance once (all tasks, or one of ${TASK_NAMES.join(", ")}); for cron when MAINTENANCE_ENABLED=false.`,
  async run(args, deps) {
    const only = readTask(args);
    const database = loadDatabaseSettings(deps.env);
    if (!database.url) throw new UsageError("DATABASE_URL is not set.");
    const settings = loadMaintenanceSettings(deps.env);
    const pool = deps.createPool(database);
    try {
      deps.log(describeRun(await deps.runMaintenance({ pool, settings, now: deps.now, only })));
    } finally {
      await pool.end();
    }
    return 0;
  },
};

const COMMANDS: Record<string, Command> = { "maintenance:run": maintenanceRun };

function usage(): string[] {
  return [
    "Usage: npm run cli -- <command>",
    "",
    ...Object.values(COMMANDS).flatMap((command) => [
      `  ${command.usage}`,
      `      ${command.summary}`,
    ]),
  ];
}

/** Runs the command in `argv` and returns the exit code. */
export async function runCli(argv: string[], deps: CliDeps): Promise<number> {
  const [name, ...args] = argv;
  if (name === "--help" || name === "help") {
    usage().forEach(deps.log);
    return 0;
  }
  const command = name === undefined ? undefined : COMMANDS[name];
  if (!command) {
    if (name !== undefined) deps.error(`Unknown command ${name}.`);
    usage().forEach(deps.error);
    return 1;
  }
  try {
    return await command.run(args, deps);
  } catch (error) {
    deps.error(error instanceof Error ? error.message : String(error));
    if (error instanceof UsageError) deps.error(`Usage: ${command.usage}`);
    return 1;
  }
}
