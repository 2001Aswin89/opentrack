/**
 * The release check (docs/TEST-PLAN.md S37-01 to S37-05): runs the shipped
 * `docker/docker-compose.yml` as a stranger would, in throwaway Compose projects, and checks the
 * start, the settings, restarts and upgrades, a backup restored elsewhere and an export imported
 * elsewhere. Each installation is set up with the setup token from its own log and then signed
 * in to (S58-04), as a stranger would. Needs Docker with Compose; CI runs it on every pull request
 * (job `release-check`).
 *
 *   node --experimental-strip-types scripts/release-check.mts
 *
 * - `RELEASE_CHECK_IMAGE`: the image being released (default: built here as opentrack:release-check).
 * - `RELEASE_CHECK_FROM_IMAGE`: a published release to create the data on first, for a real upgrade.
 * - `RELEASE_CHECK_KEEP=true`: leave the projects and their folders for a look afterwards.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const image = process.env.RELEASE_CHECK_IMAGE || "opentrack:release-check";
const fromImage = process.env.RELEASE_CHECK_FROM_IMAGE || "";
const keep = process.env.RELEASE_CHECK_KEEP === "true";
const run = randomBytes(3).toString("hex");

/** One installation: a folder holding the shipped compose file and its own `.env`. */
type Install = {
  name: string;
  dir: string;
  port: number;
  env: Record<string, string>;
  /** The owner's session cookie, once signed in. */
  cookie?: string;
};

/** The owner every installation is set up with (TEST-PLAN S58-04). */
const OWNER = {
  name: "Release Check",
  email: "release-check@example.com",
  password: randomBytes(12).toString("hex"),
  workspaceName: "Release check",
};
const installs: Install[] = [];

function sh(cmd: string, args: string[], options: { cwd?: string; input?: string | Buffer } = {}) {
  return execFileSync(cmd, args, {
    cwd: options.cwd,
    input: options.input,
    encoding: "buffer",
    stdio: [options.input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    maxBuffer: 256 * 1024 * 1024,
  });
}

function compose(install: Install, args: string[], input?: string | Buffer) {
  return sh("docker", ["compose", "-p", install.name, ...args], { cwd: install.dir, input });
}

function writeEnv(install: Install) {
  const lines = Object.entries(install.env).map(([key, value]) => `${key}=${value}`);
  writeFileSync(join(install.dir, ".env"), `${lines.join("\n")}\n`);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
}

async function createInstall(label: string, appImage: string, extra: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), `opentrack-${label}-`));
  copyFileSync(join(root, "docker", "docker-compose.yml"), join(dir, "docker-compose.yml"));
  copyFileSync(join(root, "docker", "Caddyfile"), join(dir, "Caddyfile"));
  const port = await freePort();
  const install: Install = {
    name: `opentrack-check-${run}-${label}`,
    dir,
    port,
    // Only the password is required (S37-01); the port is chosen so checks can run side by side.
    env: {
      POSTGRES_PASSWORD: randomBytes(18).toString("hex"),
      APP_PORT: String(port),
      OPENTRACK_IMAGE: appImage,
      ...extra,
    },
  };
  writeEnv(install);
  installs.push(install);
  return install;
}

async function waitReady(install: Install) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const res = await fetch(`http://127.0.0.1:${install.port}/api/v1/readyz`).catch(() => null);
    if (res?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${install.name} did not answer /api/v1/readyz within 2 minutes.`);
}

async function up(install: Install, services: string[] = []) {
  compose(install, ["up", "-d", "--no-build", "--wait", ...services]);
  if (services.length === 0 || services.includes("app")) await waitReady(install);
}

async function send(install: Install, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`http://127.0.0.1:${install.port}/api/v1${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(install.cookie ? { cookie: install.cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} answered ${res.status}: ${await res.text()}`);
  return res;
}

async function api<T>(install: Install, path: string, body?: unknown): Promise<T> {
  return (await (await send(install, path, body)).json()) as T;
}

/** The setup token a new installation printed in its log, as a stranger would find it. */
function setupTokenFromLogs(install: Install): string {
  const logs = compose(install, ["logs", "--no-log-prefix", "app"]).toString();
  const after = logs.slice(logs.indexOf("enter this setup token:"));
  const token = after
    .split("\n")
    .map((line) => line.trim())
    .find((line) => /^[\w-]{43}$/.test(line));
  if (!token) throw new Error(`${install.name} printed no setup token in its log.`);
  return token;
}

/** Sets a new installation up with the token from its log, or signs in to one already set up. */
async function signIn(install: Install) {
  const status = await api<{ needsSetup: boolean }>(install, "/setup/status");
  const res = status.needsSetup
    ? await send(install, "/setup", { ...OWNER, setupToken: setupTokenFromLogs(install) })
    : await send(install, "/auth/sign-in", { email: OWNER.email, password: OWNER.password });
  const cookie = res.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error(`${install.name} set no session cookie.`);
  install.cookie = cookie;
}

type Project = { id: string; key: string; name: string };
type Task = { number: number; title: string; priority: number };

/** What must survive: every project with its tasks, in a stable order. */
async function snapshot(install: Install) {
  await signIn(install);
  const { data: projects } = await api<{ data: Project[] }>(install, "/projects");
  const result = [];
  for (const project of [...projects].sort((a, b) => a.key.localeCompare(b.key))) {
    const { data: tasks } = await api<{ data: Task[] }>(
      install,
      `/tasks?projectId=${project.id}&limit=100`,
    );
    result.push({
      key: project.key,
      name: project.name,
      tasks: tasks
        .map(({ number, title, priority }) => ({ number, title, priority }))
        .sort((a, b) => a.number - b.number),
    });
  }
  return JSON.stringify(result);
}

function same(label: string, expected: string, actual: string) {
  if (expected !== actual) {
    throw new Error(`${label}: the data differs.\n  expected ${expected}\n  actual   ${actual}`);
  }
}

const results: string[] = [];
async function scenario(id: string, title: string, body: () => Promise<void>) {
  const started = Date.now();
  await body();
  results.push(`ok ${id} ${title} (${Math.round((Date.now() - started) / 1000)} s)`);
  console.log(results.at(-1));
}

async function main() {
  if (!process.env.RELEASE_CHECK_IMAGE) {
    console.log(`Building ${image}…`);
    sh("docker", ["build", "-t", image, root]);
  }

  const first = await createInstall("a", fromImage || image, { RATE_LIMIT_WRITE_PER_MIN: "77" });
  let expected = "";

  await scenario("S37-01", "docker compose up with only a password", async () => {
    await up(first);
    const app = await fetch(`http://127.0.0.1:${first.port}/app`);
    if (!app.ok) throw new Error(`/app answered ${app.status}.`);
    const published = compose(first, ["port", "app", "3000"]).toString().trim();
    if (!published.startsWith("127.0.0.1:")) {
      throw new Error(`The app's port is published on ${published}, not on this computer only.`);
    }
  });

  await scenario("S37-02", "settings in .env reach the app", async () => {
    const value = compose(first, ["exec", "-T", "app", "printenv", "RATE_LIMIT_WRITE_PER_MIN"]);
    if (value.toString().trim() !== "77") {
      throw new Error("RATE_LIMIT_WRITE_PER_MIN from docker/.env did not reach the app.");
    }
  });

  await scenario("S37-03", "data survives a restart and an upgrade", async () => {
    await signIn(first);
    for (const name of ["Release check", "Second project"]) {
      const project = await api<Project>(first, "/projects", { name });
      for (const title of ["First task", "Second task"]) {
        await api(first, "/tasks", { projectId: project.id, title: `${title} in ${name}` });
      }
    }
    expected = await snapshot(first);
    compose(first, ["stop"]);
    compose(first, ["start"]);
    await waitReady(first);
    same("After a restart", expected, await snapshot(first));

    first.env.OPENTRACK_IMAGE = image;
    writeEnv(first);
    compose(first, ["up", "-d", "--no-build", "--wait", "--force-recreate", "app"]);
    await waitReady(first);
    same("After recreating the app from the release image", expected, await snapshot(first));
  });

  await scenario("S37-04", "a backup restores into a fresh installation", async () => {
    const dump = compose(first, [
      "exec",
      "-T",
      "db",
      "pg_dump",
      "-U",
      "opentrack",
      "-Fc",
      "opentrack",
    ]);
    const restored = await createInstall("b", image);
    await up(restored, ["db"]);
    compose(
      restored,
      ["exec", "-T", "db", "pg_restore", "-U", "opentrack", "-d", "opentrack", "--no-owner"],
      dump,
    );
    await up(restored);
    same("After restoring the backup", expected, await snapshot(restored));
  });

  await scenario("S37-05", "an export imports into a fresh installation", async () => {
    const cli = ["node", "--experimental-strip-types", "--no-warnings=ExperimentalWarning"];
    compose(first, [
      "exec",
      "-T",
      "app",
      ...cli,
      "scripts/cli.mts",
      "workspace:export",
      "--file",
      "/tmp/export.json",
    ]);
    const exported = compose(first, ["exec", "-T", "app", "cat", "/tmp/export.json"]);
    const fresh = await createInstall("c", image);
    await up(fresh);
    compose(fresh, ["exec", "-T", "app", "sh", "-c", "cat > /tmp/export.json"], exported);
    compose(fresh, [
      "exec",
      "-T",
      "app",
      ...cli,
      "scripts/cli.mts",
      "workspace:import",
      "--file",
      "/tmp/export.json",
    ]);
    same("After importing the export", expected, await snapshot(fresh));
  });
}

function cleanUp() {
  if (keep) {
    for (const install of installs) console.log(`Kept ${install.name} in ${install.dir}`);
    return;
  }
  for (const install of installs) {
    try {
      compose(install, ["down", "-v", "--remove-orphans"]);
    } catch {
      console.error(
        `Could not remove ${install.name}; run docker compose -p ${install.name} down -v`,
      );
    }
    rmSync(install.dir, { recursive: true, force: true });
  }
}

try {
  await main();
  console.log(`Release check passed: ${results.length} scenarios.`);
} catch (error) {
  const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim();
  console.error(`Release check failed: ${(error as Error).message}${stderr ? `\n${stderr}` : ""}`);
  for (const install of installs) {
    try {
      console.error(compose(install, ["logs", "--tail", "40"]).toString());
    } catch {
      // The project may not have started; nothing to show.
    }
  }
  process.exitCode = 1;
} finally {
  cleanUp();
}
