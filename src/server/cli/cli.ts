import { loadDatabaseSettings, type DatabaseSettings } from "../config/database.ts";
import { loadMaintenanceSettings } from "../config/maintenance.ts";
import type { Pool } from "../data/client";
import type { ExportOptions } from "../export/export.ts";
import type { ExportCounts } from "../export/format.ts";
import type { ImportOptions } from "../export/import.ts";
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
  exportWorkspace: (options: ExportOptions) => AsyncGenerator<string>;
  importWorkspace: (options: ImportOptions) => Promise<ExportCounts>;
  /** The workspace an import goes into when none is named: the app's one workspace. */
  defaultWorkspace: (pool: Pool) => Promise<string>;
  /** A new first-run setup token, or null once set up (src/server/auth/setup-token.ts). */
  rotateSetupToken: (pool: Pool) => Promise<string | null>;
  readFile: (path: string) => Promise<string>;
  writeFile: (path: string, chunks: AsyncIterable<string>) => Promise<void>;
  appVersion: string;
};

type Command = {
  usage: string;
  summary: string;
  run: (args: string[], deps: CliDeps) => Promise<number>;
};

/** A mistake in what was typed: said plainly, with the exit code 1, and no stack trace. */
class UsageError extends Error {}

/**
 * `--name <value>` or `--name=<value>` for each allowed name (with what its value is, for the
 * message when it is missing); nothing else is accepted.
 */
function readOptions(args: string[], allowed: Record<string, string>): Record<string, string> {
  const options: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";
    const [flag = "", inline] = arg.startsWith("--") ? arg.slice(2).split(/=(.*)/s) : [""];
    const what = allowed[flag];
    if (what === undefined) throw new UsageError(`Unknown option ${arg}.`);
    const value = inline ?? args[(i += 1)];
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError(`--${flag} needs ${what}.`);
    }
    options[flag] = value;
  }
  return options;
}

/** `--task <name>`, checked against the maintenance tasks. */
function readTask(args: string[]): TaskName | undefined {
  const { task } = readOptions(args, { task: "a task name" });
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

function connect(deps: CliDeps): Pool {
  const database = loadDatabaseSettings(deps.env);
  if (!database.url) throw new UsageError("DATABASE_URL is not set.");
  return deps.createPool(database);
}

/** The workspace named by id or slug, or the only one there is. */
async function findWorkspace(pool: Pool, named: string | undefined): Promise<string> {
  const { rows } = await pool.query<{ id: string; slug: string }>(
    "select id, slug::text as slug from workspace order by created_at, id",
  );
  if (named !== undefined) {
    const found = rows.find((row) => row.id === named || row.slug === named);
    if (!found) throw new UsageError(`No workspace ${named}.`);
    return found.id;
  }
  if (rows.length === 1 && rows[0]) return rows[0].id;
  if (rows.length === 0) throw new UsageError("There is no workspace yet.");
  throw new UsageError(
    `There are ${rows.length} workspaces; name one with --workspace (${rows.map((row) => row.slug).join(", ")}).`,
  );
}

const describeCounts = (counts: ExportCounts) =>
  Object.entries(counts)
    .map(([section, count]) => `${section} ${count}`)
    .join(", ");

const workspaceExport: Command = {
  usage: "workspace:export --file <path> [--workspace <id or slug>]",
  summary: "Writes the workspace as an export file (a consistent snapshot; nothing is changed).",
  async run(args, deps) {
    const options = readOptions(args, { file: "a file path", workspace: "a workspace id or slug" });
    if (!options.file) throw new UsageError("--file is required.");
    const pool = connect(deps);
    try {
      const workspaceId = await findWorkspace(pool, options.workspace);
      let counts: ExportCounts | undefined;
      await deps.writeFile(
        options.file,
        deps.exportWorkspace({
          pool,
          workspaceId,
          now: deps.now,
          appVersion: deps.appVersion,
          onDone: (done) => (counts = done),
        }),
      );
      deps.log(`Exported to ${options.file}: ${counts ? describeCounts(counts) : "nothing"}.`);
    } finally {
      await pool.end();
    }
    return 0;
  },
};

const workspaceImport: Command = {
  usage: "workspace:import --file <path> [--workspace <id or slug>]",
  summary:
    "Loads an export file into an empty workspace (the app's own one by default), all or nothing.",
  async run(args, deps) {
    const options = readOptions(args, { file: "a file path", workspace: "a workspace id or slug" });
    if (!options.file) throw new UsageError("--file is required.");
    let document: unknown;
    try {
      document = JSON.parse(await deps.readFile(options.file));
    } catch (error) {
      throw new UsageError(
        `Could not read ${options.file}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const pool = connect(deps);
    try {
      const workspaceId =
        options.workspace === undefined
          ? await deps.defaultWorkspace(pool)
          : await findWorkspace(pool, options.workspace);
      const counts = await deps.importWorkspace({ pool, workspaceId, document });
      deps.log(`Imported ${options.file}: ${describeCounts(counts)}.`);
    } finally {
      await pool.end();
    }
    return 0;
  },
};

const setupToken: Command = {
  usage: "setup:token --rotate",
  summary:
    "Prints a new first-run setup token (the old one stops working), if the one printed at start was lost.",
  async run(args, deps) {
    if (args.length !== 1 || args[0] !== "--rotate") {
      throw new UsageError("Say setup:token --rotate to replace the setup token.");
    }
    const pool = connect(deps);
    try {
      const token = await deps.rotateSetupToken(pool);
      if (token === null) {
        deps.log("This instance is already set up; there is no setup token. Sign in instead.");
        return 0;
      }
      if (deps.env.SETUP_TOKEN) {
        deps.log("SETUP_TOKEN is set, so setup asks for that one; this new token is not used.");
      }
      deps.log(`New setup token (shown only now): ${token}`);
    } finally {
      await pool.end();
    }
    return 0;
  },
};

const COMMANDS: Record<string, Command> = {
  "maintenance:run": maintenanceRun,
  "workspace:export": workspaceExport,
  "workspace:import": workspaceImport,
  "setup:token": setupToken,
};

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
