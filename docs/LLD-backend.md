# Low-Level Design: Backend, Data, and Operations

Companion to [HLD.md](HLD.md) (section numbers below refer to it) and [LLD-frontend.md](LLD-frontend.md). Status: **Draft v0.3** (review fixes R1-R37 applied; see HLD section 21). This document is the single source for backend details; the HLD links here instead of repeating them.

Where this document refines or corrects the HLD, it says so under "HLD adjustments" (section 0). Open HLD questions are given a working default (section 0.2) so design can proceed; change the default and the affected sections.

---

## 0. Assumptions and HLD adjustments

### 0.1 HLD adjustments

| # | HLD said | LLD decision | Reason |
|---|---|---|---|
| A1 | Middleware resolves host to workspace | Next.js middleware/proxy only sets security headers, CSP nonce, and `x-request-id`. Workspace resolution happens in a server-side `withContext()` wrapper used by route handlers and server components. | Middleware may run in a restricted runtime without DB access and changes between Next.js versions; framework-independent wrapper is portable and testable. |
| A2 | Whole-row optimistic lock (`If-Match`/`version`) | **Text-field locking only (R2)**: tasks have `text_version`, bumped only when `title` or `description` changes. All other task fields (status, position, priority, assignee, due date, labels) are last-write-wins and never bump it. `PATCH` sends `textVersion` only when editing text. Projects, statuses and labels keep a body `version`. | A whole-row version made a drag conflict with the user's own open drawer. |
| A3 | `user` table owned by us | `user`, `session`, `account`, `verification` are owned by the auth library. Our tables reference `user.id`. ID type is decided in the M2 auth spike (see 5.1). | Avoid fighting the library's schema. |
| A4 | RLS "defense in depth before multi mode" | **(R5, revised)** The `app.workspace_id` plumbing (set on every transaction) is built from M2, but the RLS policies are **authored in M2 and enabled at M5**, together with the non-superuser role requirement and the isolation test matrix. | Policies only protect multi mode. Deferring them removes FORCE-RLS, migration and role complexity from v0.1 while keeping the retrofit cheap, because every query already runs under a workspace context. |
| A5 | Membership/domain tables under RLS | `membership` and `workspace_domain` are **not** under RLS; they are routing/identity tables reachable only through `server/tenancy`. | Resolving "which workspaces can this user enter" must happen before a workspace is selected. |
| A6 | Outbox table reserved | MVP has an in-process `emit(event)` whose only subscriber writes `activity` in the same transaction. No outbox table until webhooks exist. | YAGNI; the seam is the `emit` call sites. |
| A7 | Board loads tasks | Board columns are **paginated** (first page of every column in one request, see A15; "load more" per column). | Scales to large projects without one huge payload. |
| A8 | `id` primary keys | **Composite `(workspace_id, id)` primary keys (R1)** on all tenant tables. | Postgres requires the partition key in every primary key; this keeps partitioning or distribution by tenant possible. |
| A9 | Mock re-implements rules | **`src/shared/domain` (R6)**: pure rule functions used by services and `LocalRepository`. | One source of truth for business rules. |
| A10 | `sort=position` across a project | **`sort=board` (R3)**: status order, then position. | Positions are only comparable within one status. |
| A11 | Server rendering data path unspecified | **Server components call services directly (R13)** via `getRequestContext()`. | No HTTP self-calls or cookie forwarding. |
| A12 | Optional setup token | **Always required (R12)**: generated at first boot if `SETUP_TOKEN` is unset. | Fresh public instances could otherwise be claimed by anyone. |
| A13 | One joined query for session + membership (v0.2) | **Two lookups (R28)**: the auth library's `getSession` (its own storage and cookie format), then one query for workspace status + membership. A single joined query only if the M2 spike shows the library documents its session storage as stable. | Reading the library's tables directly bypasses its cookie signing and caching and breaks on library upgrades. |
| A14 | Background jobs "later" (pg-boss) | **Maintenance runner from M2 (R27)**, section 8, plus CLI equivalents. | v0.1 needs purges, retention, renormalisation and session cleanup; a queue library is unnecessary for those. |
| A15 | Board = counts endpoint + one query per column | **One-request board endpoint (R31)**; per-column "load more" uses `GET /tasks`. | 10 statuses meant 11 requests on every window focus. |
| A16 | Any `Host` accepted in single mode | **Host validation (R33)**, section 5.3. | Blocks DNS rebinding against instances on private networks. |
| A17 | "Overdue" defined twice | **Client date for display; workspace timezone for server-side features (R34)**. | Section 13. |
| A18 | Labels writable by admins only (matrix) vs members (endpoint table) | **Members manage labels (R35)**. | Matches the drawer's create-inline flow. |

### 0.2 Working defaults for open HLD questions

| HLD Q | Default used here |
|---|---|
| Q3 description format | Markdown text (stored as text, rendered sanitised). Rich editor is a later swap behind the same field. |
| Q4 email | v0.1 has no email. No verification or reset flows. Admin CLI resets passwords. |
| Q5 Postgres | 15+. |
| Q6 roles | Owner only in M2; owner, admin and member from M2.5; guest reserved. |

---

## 1. Module design (server)

```
src/server/
├── config/
│   ├── env.ts            zod-parsed environment, exported as `config` (frozen)
│   └── guards.ts         boot-time safety checks (weak secrets, DB role flags)
├── tenancy/
│   ├── resolve.ts        resolveWorkspace(host) -> Workspace | null
│   ├── context.ts        WorkspaceContext type, buildContext(req)
│   └── modes.ts          single/multi behaviours
├── auth/
│   ├── auth/             sign-in, in-house (ADR 0009): password, tokens, cookies, setup token, accounts
│   ├── session.ts        getSession(req) -> Principal | null
│   ├── permissions.ts    can(ctx, action, resource?)
│   └── csrf.ts           assertSameOrigin(req)
├── data/
│   ├── client.ts         pg Pool (only importer of the pool)
│   ├── tx.ts             withWorkspaceTx(ctx, fn)
│   ├── queries/          projects.ts, statuses.ts, tasks.ts, labels.ts, activity.ts
│   ├── migrate.ts        advisory-locked migration runner
│   └── maintenance.ts    maintenance runner (section 8)
├── services/
│   ├── setup.service.ts
│   ├── workspace.service.ts
│   ├── project.service.ts
│   ├── status.service.ts
│   ├── task.service.ts
│   ├── label.service.ts
│   ├── activity.service.ts
│   ├── member.service.ts       (M2.5)
│   ├── invitation.service.ts   (M2.5)
│   ├── comment.service.ts      (M2.5)
│   └── export.service.ts       (export and import)
├── events/
│   ├── bus.ts            emit(), subscribe() (in-process, synchronous within tx)
│   └── subscribers/activity.ts
├── http/
│   ├── route.ts          route() wrapper: parse, auth, ctx, tx, errors, logging
│   ├── errors.ts         AppError hierarchy + problem+json mapper
│   ├── pagination.ts     cursor encode/decode
│   ├── ratelimit.ts      in-process token bucket
│   └── headers.ts        security headers builder
├── logging/logger.ts     pino instance, child-logger helpers
└── cli/                  admin CLI entrypoints (section 12)
```

### 1.1 Dependency rules (enforced by ESLint `no-restricted-imports` + a unit test that scans imports)

```
app/api/**  ->  http/route  ->  services  ->  data/queries  ->  data/tx  ->  data/client
                                   |-> auth/permissions
                                   |-> events/bus
services never import from http/ or app/.
data/queries never import from services/.
Only data/client.ts imports `pg`.
Only auth/auth.ts imports the auth library.
Server components in src/app may call services directly via getRequestContext(); client modules never import src/server.
src/shared/domain/*: pure rules (ordering, subtask depth, completed_at, text-version patch rules) used by BOTH services and LocalRepository.
src/shared/domain/ordering.ts is the only ordering implementation (wraps fractional-indexing).
Every query on a tenant table filters on workspace_id first (composite primary keys lead with it). A test runs EXPLAIN on
the main queries against a seeded database and fails on a sequential scan of task, activity or comment (R25).
```

### 1.2 The `route()` wrapper

**Built in M2 (step 6, ahead of sign-in)** as one function rather than a wrapper per route: `src/server/http/api.ts` (`createApi`) takes a standard `Request` and returns a `Response`, with a small router (`router.ts`) and the problem+json mapper (`problem.ts`); `src/app/api/v1/[...path]/route.ts` hands every request to it. Order of operations as below, minus rate limiting and the session (the single-user stand-in `tenancy/single-user.ts` answers "who is calling"; sign-in replaces only that). Additions to the endpoint table: `GET /tasks/counts`, `POST /tasks/{id}/restore` (Undo of a delete), `POST /statuses/{id}/reorder` (for a caller holding only a status id). An unreadable cursor is `bad_request` in both stores. `src/client/http/http-repositories.ts` is the app's side; tests wire its `fetch` straight into `createApi`, so the whole path runs without a server.

Every handler is declared through one wrapper so cross-cutting behaviour cannot be forgotten.

```ts
// sketch
export const POST = route({
  auth: "user",                       // "public" | "setup" | "user"
  body: CreateTaskInput,              // zod schema (src/shared)
  query: undefined,
  rateLimit: { key: "write", ... },   // optional override
  handler: async ({ ctx, body }) => taskService.create(ctx, body),
  status: 201,                        // default success status
});
```

Order of operations inside the wrapper:

1. Assign `requestId` (incoming `x-request-id` if valid, else new UUID); create child logger.
2. Rate limit (by IP for `public`/`setup`, by user for `user`).
3. For non-GET/HEAD/OPTIONS: `assertSameOrigin(req)` (section 6.3).
4. Parse params/query/body with zod; on failure throw `ValidationError` with per-field errors. Body size cap 1 MB (global), 64 KB for most routes.
5. Validate the host (section 5.3; health endpoints exempt), then resolve the request context (section 5.2, R28): the auth library's `getSession`, then **one query** for workspace status and membership. Only the host-to-workspace-id mapping may be cached in-process; workspace status and membership are always read fresh, so suspension and role changes apply immediately. Missing session -> `401`. User not a member of the resolved workspace, or workspace not `active` -> `404` (not `403`, to avoid leaking workspace existence).
6. Open `withWorkspaceTx(ctx, ...)`; run handler; commit.
7. Serialize result through the response zod schema in non-production (assert), pass-through in production.
8. Map thrown errors to `application/problem+json`; log with level by class (4xx info/warn, 5xx error).
9. Always set `x-request-id`, `Cache-Control: no-store` on API responses.

`withWorkspaceTx`:

```ts
async function withWorkspaceTx<T>(ctx, fn: (tx) => Promise<T>, opts?: { readOnly?: boolean }) {
  return db.transaction(async (tx) => {
    // one round trip; `true` => local to this transaction (R11)
    await tx.execute(sql`select set_config('app.workspace_id', ${ctx.workspaceId}, true),
                                set_config('app.user_id', ${ctx.userId}, true),
                                set_config('statement_timeout', ${String(config.STATEMENT_TIMEOUT_MS)}, true)`);
    return fn(tx);
  }, { accessMode: opts?.readOnly ? "read only" : "read write", isolationLevel: "read committed" });
}
```

### 1.3 Composition root and dependency injection

Services are plain functions grouped per resource, created once by a composition root that passes their dependencies explicitly. No DI framework.

```ts
// src/server/container.ts (sketch)
export function createServices(deps: {
  db: Database;            // data layer (withWorkspaceTx, queries)
  events: EventBus;        // in-process bus (activity subscriber)
  clock: () => Date;       // injectable for deterministic tests
  newId: () => string;     // UUIDv7 generator, injectable for tests
  config: Config;          // typed configuration
}) {
  return {
    projects: createProjectService(deps),
    tasks: createTaskService(deps),
    labels: createLabelService(deps),
    // ...
  };
}
```

Route handlers and server components get services from one module-level instance (`getServices()`); tests build their own with fakes for the clock, ids or event bus. Each service depends only on the members of `deps` it uses (interface segregation), and replaceable infrastructure (storage driver, search provider, mailer, rate limiter) is passed in the same way as an interface (dependency inversion).

`set_config(..., true)` is transaction-local and PgBouncer-transaction-pooling safe. Isolation is `READ COMMITTED` everywhere; the few operations needing stronger guarantees use per-column advisory locks and explicit row locks (sections 4.3-4.5). The pool sets `idle_in_transaction_session_timeout` (`IDLE_TX_TIMEOUT_MS`) on every new connection, so a stuck handler cannot hold locks indefinitely.

---

## 2. Configuration

```ts
// src/server/config/env.ts (shape)
// bool(): accepts only "true"/"1"/"false"/"0" (R29). Never use z.coerce.boolean(): it turns the string "false" into true.
const bool = (d: boolean) =>
  z.enum(["true", "1", "false", "0"]).default(d ? "true" : "false").transform(v => v === "true" || v === "1");

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: z.coerce.number().default(3000),
  LOG_LEVEL: z.enum(["fatal","error","warn","info","debug","trace"]).default("info"),

  DATABASE_URL: z.string().url(),
  DATABASE_URL_MIGRATE: z.string().url().optional(),   // direct, owner-capable connection; defaults to DATABASE_URL
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_POOLED: bool(false),                              // true when DATABASE_URL points at PgBouncer
  STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(1000).default(15000),
  IDLE_TX_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
  RUN_MIGRATIONS: bool(true),

  PUBLIC_URL: z.string().url().optional(),             // required in single mode
  ALLOWED_HOSTS: z.string().optional(),                // extra comma-separated hosts accepted in single mode (R33)
  DEPLOYMENT_MODE: z.enum(["single","multi"]).default("single"),
  BASE_DOMAIN: z.string().optional(),                  // required in multi mode
  TRUST_PROXY: bool(false),                            // honour X-Forwarded-Host/Proto/For

  AUTH_SECRET: z.string().min(32),
  SETUP_TOKEN: z.string().min(16).optional(),          // override; otherwise generated at first boot (4.2)
  ALLOW_SIGNUP: z.enum(["closed","open"]).default("closed"),   // multi mode only
  INVITE_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  THEME_FILE: z.string().optional(),                   // path to a CSS file of token overrides, served at /theme.css (DESIGN.md 0)

  METRICS_TOKEN: z.string().min(16).optional(),        // enables /metrics when set
  RATE_LIMIT_ENABLED: bool(true),
  MAINTENANCE_ENABLED: bool(true),                     // false = run `cli maintenance:run` from cron instead
  MAINTENANCE_INTERVAL_MIN: z.coerce.number().int().min(1).default(15),
  SOFT_DELETE_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
  ACTIVITY_RETENTION_DAYS: z.coerce.number().int().min(0).default(0),   // 0 = keep forever
  LIMIT_MAX_PROJECTS: z.coerce.number().int().optional(),               // multi mode, per workspace
  LIMIT_MAX_TASKS: z.coerce.number().int().optional(),
}).superRefine(/* cross-field: single => PUBLIC_URL; multi => BASE_DOMAIN; prod => reject known-default secrets */);
```

Boot sequence (`instrumentation.ts` / server start hook):

1. Parse env; on failure print a human-readable list of problems and exit non-zero.
2. `guards.checkDbRole()` (from M5, when RLS is enabled): query `pg_roles` for the connected role. In **multi mode**, refuse to start if it is a superuser or has `BYPASSRLS`. Single mode only logs an informational note. `guards.checkPooling()`: if `DB_POOLED=true` and `DATABASE_URL_MIGRATE` is unset while `RUN_MIGRATIONS=true`, refuse to start (R10).
3. If `RUN_MIGRATIONS`: run migrations (section 3.5).
4. If no user exists: setup-token bootstrap (section 4.2).
5. If `MAINTENANCE_ENABLED`: start the maintenance runner (section 8).
6. Mark ready (`/readyz` returns 200).

The boot hook runs only in the Node.js runtime (`process.env.NEXT_RUNTIME === "nodejs"`); Next.js also loads `instrumentation.ts` for the Edge runtime. The database pool is a module-level singleton (stored on `globalThis` in development so hot reload does not create new pools).

Parsing of booleans uses an explicit `"true"|"1"` / `"false"|"0"` transform (z.coerce.boolean treats any non-empty string as true; do not use it raw).

**Connection budget (R10):** `replicas x DB_POOL_MAX` plus migration and admin connections must stay below Postgres `max_connections` minus a safety margin of 10. Beyond roughly 8 replicas use PgBouncer in transaction mode, set `DB_POOLED=true`, and provide `DATABASE_URL_MIGRATE` as a **direct** connection: session-level advisory locks (migrations, setup bootstrap) and `LISTEN` do not work through transaction pooling. With `DB_POOLED=true` the driver must not use named prepared statements.

---

## 3. Database design

### 3.1 Roles

| Role | Purpose | Privileges |
|---|---|---|
| `pm_owner` (or the provided `DATABASE_URL_MIGRATE` role) | Runs migrations; owns objects | DDL |
| `pm_app` | Runtime | `SELECT/INSERT/UPDATE/DELETE` on tables; **not** superuser, no `BYPASSRLS` |

v0.1 to M4: a single role is acceptable (the docs still recommend a non-superuser). The migration role must own the database, because `pg_trgm` and `citext` are created by migrations (both are trusted extensions since Postgres 13, so database owners can create them). At M5 the two-role setup becomes mandatory for multi mode: the reference `docker/postgres/init.sql` creates both roles, `FORCE ROW LEVEL SECURITY` applies RLS to the table owner but never to superusers, and the boot guard (section 2) enforces it.

### 3.2 Schema (SQL is the source of truth)

Conventions (R1): every tenant table has a **composite primary key `(workspace_id, id)`** (`id` is UUIDv7 generated in the app), so tables can later be natively partitioned or distributed by `workspace_id` (Postgres requires the partition key in every primary key and unique constraint). All other unique constraints on tenant tables also include `workspace_id`. Other tables reference `(workspace_id, id)` with composite foreign keys. `timestamptz` everywhere; `text` + `check` instead of Postgres enums (easier migrations).

```sql
create extension if not exists pg_trgm;
create extension if not exists citext;

-- ===== tenancy / identity (no RLS) =====
create table workspace (
  id          uuid primary key,
  name        text not null check (char_length(name) between 1 and 100),
  slug        citext not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  status      text not null default 'active' check (status in ('active','suspended')),
  timezone    text not null default 'UTC',                -- IANA name; validated in the app
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table workspace_domain (
  host         citext primary key,                 -- 'acme.example.com' or custom domain
  workspace_id uuid not null references workspace(id) on delete cascade,
  kind         text not null check (kind in ('subdomain','custom')),
  verified_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index on workspace_domain (workspace_id);

-- Built in migration 0006 (in-house sign-in, ADR 0009): app_user (id uuid, email citext unique, name,
-- password_hash), session (token_hash, user_id, last_used_at, expires_at) and instance_setting.
-- "user" is a reserved word in Postgres, hence app_user.

create table membership (
  workspace_id uuid not null references workspace(id) on delete cascade,
  user_id      <user id type> not null references "user"(id) on delete cascade,
  role         text not null check (role in ('owner','admin','member','guest')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on membership (user_id);

-- ===== tenant data (RLS policies written now, enabled at M5; section 3.3) =====
create table project (
  id               uuid not null,
  workspace_id     uuid not null references workspace(id) on delete cascade,
  key              text not null check (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name             text not null check (char_length(name) between 1 and 100),
  description      text not null default '' check (char_length(description) <= 5000),
  color            text not null default 'blue',            -- palette name, validated against src/shared/palette.ts (DESIGN.md 3.5)
  next_task_number integer not null default 1,
  archived_at      timestamptz,
  version          integer not null default 1,
  created_by       <user id type> references "user"(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, key)
);

create table status (
  id           uuid not null,
  workspace_id uuid not null,
  project_id   uuid not null,
  name         text not null check (char_length(name) between 1 and 50),
  category     text not null check (category in ('todo','active','done')),
  position     text not null collate "C",
  version      integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, project_id, id),
  unique (workspace_id, project_id, name),
  foreign key (workspace_id, project_id) references project (workspace_id, id) on delete cascade
);
create index on status (workspace_id, project_id, position);

create table task (
  id             uuid not null,
  workspace_id   uuid not null,
  project_id     uuid not null,
  number         integer not null,
  title          text not null check (char_length(title) between 1 and 500),
  description    text not null default '' check (char_length(description) <= 50000),
  status_id      uuid not null,
  priority       smallint not null default 0 check (priority between 0 and 4),
  assignee_id    <user id type> references "user"(id) on delete set null,
  parent_id      uuid,
  due_date       date,
  position       text not null collate "C",
  text_version   integer not null default 1,              -- bumped only by title/description edits (R2)
  created_by     <user id type> references "user"(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  completed_at   timestamptz,
  deleted_at     timestamptz,
  search         tsvector generated always as
                   (to_tsvector('simple', coalesce(title,'') || ' ' || left(coalesce(description,''), 10000))) stored,
  primary key (workspace_id, id),
  unique (workspace_id, project_id, number),
  foreign key (workspace_id, project_id) references project (workspace_id, id) on delete cascade,
  foreign key (workspace_id, project_id, status_id) references status (workspace_id, project_id, id),
  foreign key (workspace_id, parent_id) references task (workspace_id, id) on delete cascade,
  check (parent_id is null or parent_id <> id)
);
-- not partial: it also backs the task -> status foreign-key check, which must see soft-deleted rows (R24)
create index task_board_idx   on task (workspace_id, project_id, status_id, position, id);
create index task_updated_idx on task (workspace_id, project_id, updated_at desc, id)      where deleted_at is null;
create index task_due_idx     on task (workspace_id, due_date, id) where deleted_at is null and due_date is not null;
create index task_assignee_idx on task (workspace_id, assignee_id) where deleted_at is null;
create index task_parent_idx  on task (workspace_id, parent_id) where parent_id is not null;
create index task_search_idx  on task using gin (search);
create index task_title_trgm  on task using gin (title gin_trgm_ops);

create table label (
  id           uuid not null,
  workspace_id uuid not null references workspace(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 50),
  color        text not null default 'gray',                -- palette name, validated against src/shared/palette.ts (DESIGN.md 3.5)
  version      integer not null default 1,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, id)
);
create unique index label_name_uq on label (workspace_id, lower(name));

create table task_label (
  workspace_id uuid not null,
  task_id      uuid not null,
  label_id     uuid not null,
  primary key (workspace_id, task_id, label_id),
  foreign key (workspace_id, task_id)  references task  (workspace_id, id) on delete cascade,
  foreign key (workspace_id, label_id) references label (workspace_id, id) on delete cascade
);
create index on task_label (workspace_id, label_id);

create table activity (
  id           uuid not null,
  workspace_id uuid not null,
  task_id      uuid not null,
  actor_id     <user id type> references "user"(id) on delete set null,
  type         text not null,
  payload      jsonb not null default '{}',
  created_at   timestamptz not null default now(),
  primary key (workspace_id, id),
  foreign key (workspace_id, task_id) references task (workspace_id, id) on delete cascade
);
create index on activity (workspace_id, task_id, created_at desc, id);

-- ===== team (M2.5) =====
create table invitation (
  id           uuid not null,
  workspace_id uuid not null references workspace(id) on delete cascade,
  token_hash   text not null,                        -- sha-256 of the random token in the link
  role         text not null check (role in ('admin','member')),
  created_by   <user id type> references "user"(id) on delete set null,
  expires_at   timestamptz not null,
  accepted_by  <user id type> references "user"(id) on delete set null,
  accepted_at  timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, token_hash)
);

create table comment (
  id           uuid not null,
  workspace_id uuid not null,
  task_id      uuid not null,
  author_id    <user id type> references "user"(id) on delete set null,
  body         text not null check (char_length(body) between 1 and 10000),   -- markdown
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  primary key (workspace_id, id),
  foreign key (workspace_id, task_id) references task (workspace_id, id) on delete cascade
);
create index on comment (workspace_id, task_id, created_at, id);

create table idempotency_key (            -- reserved; created when first needed (post-MVP)
  workspace_id uuid not null, key text not null, request_hash text not null,
  response jsonb, created_at timestamptz not null default now(),
  primary key (workspace_id, key)
);

-- ===== instance-wide and security tables (no RLS) =====
create table instance_setting (           -- e.g. 'setup_token_hash' (4.2)
  key        text primary key,
  value      text not null,
  created_at timestamptz not null default now()
);

create table audit_log (                  -- security/admin events, append-only (R15)
  id           uuid primary key,
  workspace_id uuid references workspace(id) on delete set null,
  actor_id     <user id type> references "user"(id) on delete set null,
  type         text not null,             -- auth.sign_in, auth.sign_in_failed, auth.sign_out, setup.completed, member.role_changed, export.run, import.run
  ip           inet,
  user_agent   text,
  payload      jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index on audit_log (workspace_id, created_at desc);
```

Notes:

- `task.parent_id` composite FK enforces same-workspace parentage. **Same-project** parentage and **max depth 1** are enforced in the service (and covered by tests); a deferred trigger is a hardening option.
- `task -> status` FK is `(workspace_id, project_id, status_id)`, so a task cannot point at another project's status. No `ON DELETE` clause: deleting a status requires reassigning its tasks first (section 4.5).
- `on delete cascade` from `task.parent_id`: only hard deletes cascade; user-facing deletes are soft (4.4).
- `activity.task_id` cascades on hard purge only.
- `activity` is expected to be the largest table (one row per change). Tenant partitioning (hash on `workspace_id`) and time partitioning (range on the UUIDv7 `id`, which is time-ordered) are both compatible with its `(workspace_id, id)` primary key; partitioning on `created_at` is **not**, because the partition key must be part of the primary key (R30). `ACTIVITY_RETENTION_DAYS` (default 0 = keep) lets operators prune it via the maintenance runner (section 8).
- Every query leads with `workspace_id` (section 1.1). In particular, lookups "by id" are always `where workspace_id = $w and id = $id`; a query on `id` alone cannot use the composite primary key on Postgres 15-17.
- The search vector indexes only the first 10,000 characters of the description, to bound write amplification on large edits; the trigram index covers titles.
- `project.next_task_number` is a per-project hotspot by design (4.3). If create throughput per project ever matters, move the counter to its own table.
- Project and label colours store a **palette name**, not a hex value, so each colour renders correctly in light and dark themes and the palette can be tuned without data migrations (DESIGN.md section 3.5). The list of names lives **only** in `src/shared/palette.ts` and is enforced by the zod schemas; there is deliberately no database check constraint, so adding a colour never needs a migration. An unknown name (for example from an older export) renders as `gray`.

### 3.3 Row-level security (authored in M2, enabled at M5; R5)

In M2 these policies are written and kept in `migrations/rls/` but **not applied**. The application already sets `app.workspace_id` on every transaction, so enabling them at M5 is one migration plus the isolation test matrix. Until then, tenant scoping is enforced by the data-access layer (layer 2 in HLD 7.2).

Applied to: `project, status, task, label, task_label, activity, invitation, comment` (and `idempotency_key`).

```sql
alter table task enable row level security;
alter table task force  row level security;
create policy tenant_isolation on task
  using      (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
-- repeated per table through a migration helper function
```

`nullif(..., '')` makes an unset variable yield `NULL` -> policy matches nothing (fail closed). `membership`, `workspace`, `workspace_domain` and the auth tables are intentionally outside RLS (A5); they are queried only by `server/tenancy`, `server/auth`, and `setup.service`, which have their own access rules.

### 3.4 Triggers and database-side rules

- `updated_at` maintained by the application (explicit in UPDATE queries) rather than triggers, to keep behaviour visible and testable. A schema test asserts every UPDATE query helper sets it, and increments `version` on projects, statuses and labels (tasks bump `text_version` only on text edits).
- `completed_at` set/cleared by the service when the target status category enters/leaves `done`.

### 3.5 Migrations

**Built in M2 step 2, with two departures from the text below, chosen for speed and clarity:** (1) migrations are plain, hand-written SQL files in `migrations/` (`0001_initial.sql`, run in name order), and queries use `pg` directly with parameters: no drizzle-kit or Drizzle schema. The shared zod schemas already define every shape, and one conformance suite will check the browser store and the database against each other. Revisit if hand-written queries become a burden. (2) User columns (`assignee_id`, `created_by`, `actor_id`) are plain `text` ids with no foreign key until the user table arrives with sign-in; the other M2.5 and security tables arrive with their features. The runner (`src/server/data/migrate.ts`) keeps a `schema_migration` table with each file's checksum and refuses a file edited after it was applied; `npm run db:migrate` runs it, `migrations/rls/` holds the row-level security policies, not applied until M5.

- Tool: drizzle-kit generates SQL into `drizzle/NNNN_name.sql`; **we edit and review** generated SQL (RLS statements, extensions, partial indexes are hand-written in dedicated migrations).
- Runner (`data/migrate.ts`): connect with `DATABASE_URL_MIGRATE ?? DATABASE_URL` (which **must be a direct, non-pooled connection**, enforced when `DB_POOLED=true`; R10); `select pg_advisory_lock(727274)`; apply pending migrations in one transaction each; release lock. Replicas starting together serialize safely.
- Safety (R19): CI runs a lint over new migration files that fails on destructive statements (`DROP TABLE`, `DROP COLUMN`, column type changes, `NOT NULL` on existing columns without a default) unless the file carries an explicit `-- destructive: approved` marker with a linked expand/contract plan. The upgrade docs require a backup before upgrading; rolling back after a migration means restoring that backup.
- Policy: forward-only. Destructive change = expand (add new, dual-write/backfill) in release N, contract (drop) in release N+1 at the earliest. Each release notes "migration requires downtime: yes/no".
- CI check: migrate empty DB -> run test-suite; migrate from the previous release's dump -> run smoke queries.
- `/readyz` compares applied migration count/hash to the bundled set.

---

## 4. Services: behaviour specification

Notation: `ctx` = `{ workspaceId, userId, role }`. All mutating services: permission check -> validate business rules -> write -> `emit(event)` (activity written in same tx) -> return DTO. All use the tx provided by the wrapper.

### 4.1 Permissions

```ts
type Action =
  | "workspace.read" | "workspace.update"
  | "project.read" | "project.create" | "project.update" | "project.archive"
  | "status.manage"
  | "task.read" | "task.create" | "task.update" | "task.delete"
  | "label.read" | "label.manage"
  | "export.run"
  | "member.read" | "member.invite" | "member.manage"          // M2.5
  | "comment.create" | "comment.moderate";                    // M2.5 (own comments: author check in the service)

const matrix: Record<Role, Set<Action>> = { owner: ALL, admin: ALL_EXCEPT(["workspace.update:owner-only-fields"]), member: ..., guest: ... };
export function can(ctx, action: Action, resource?: unknown): boolean
export function assertCan(ctx, action, resource?): void   // throws ForbiddenError
```

v0.1 matrix (matches HLD section 9): owner: all; admin: all except transferring ownership, deleting the workspace, and changing or removing the owner; member: read all, `task.create/update/delete`, `label.manage` (R35), `comment.create` (edit/delete own); guest: none (reserved). A unit test snapshots the matrix so changes are deliberate.

### 4.2 Setup service

State machine: `NEEDS_SETUP` (no user) -> `READY`.

```
GET  /api/v1/setup/status   -> { needsSetup: boolean, requiresToken: boolean, mode }
POST /api/v1/setup          body { email, password, name, workspaceName, setupToken? }
```

`POST /setup` algorithm (single transaction):

1. `select pg_advisory_xact_lock(727275)` (serialises concurrent setup attempts).
2. If any user exists -> `409 setup_completed` (indistinguishable result for repeated attempts).
3. Verify the setup token (R12): constant-time compare of the body token against `SETUP_TOKEN` if set, otherwise against the hash in `instance_setting['setup_token_hash']`. Mismatch -> `403 invalid_setup_token`.
4. Create user via auth library API (hashing handled by it), create workspace (`slug` from name, de-duplicated), membership `owner`; create a sample project? **No** (empty state teaches the UI; a `Load demo data` button exists in Settings in dev builds only).
5. Create session, return `201` + `Set-Cookie`.

**Setup-token bootstrap (R12).** A token is always required. At boot, if no user exists and `SETUP_TOKEN` is unset, the app takes an advisory lock (direct connection), and if no `setup_token_hash` row exists, generates a random 32-byte token, stores only its hash, and prints the plaintext **once** in the logs together with the setup URL. Replicas that boot later find the row and print nothing. If the log is lost, the admin CLI `setup:token --rotate` issues a new one. The row is deleted when setup completes; `/setup/status` returns `requiresToken: true` until then.

In `multi` mode, setup creates the *platform admin* user and the first workspace; later workspace creation uses `POST /workspaces` (post-MVP/M5).

### 4.3 Project service

**Built in M2 (step 4, ahead of sign-in)**: `services/project.service.ts`, `status.service.ts` and `label.service.ts` over `data/queries/*`, taking a `ServiceContext` (pool, workspace, clock, id source, translate, actor). Notes where the build made a choice the text leaves open: project creation takes a per-workspace advisory lock, because the key and colour are chosen by looking at the others (S22-06); lists sort by `lower(name)`, which is case-insensitive but not locale-aware; the `activity.payload` column holds the whole entry as the shared schema defines it (the `type` column repeats `payload.type`); `src/test/conformance/` holds the behaviour suite that the browser store and these services both pass.

- `create`: validate `key` uniqueness (catch unique violation -> `409 key_taken`); insert project; create default statuses `Backlog(todo) / To Do(todo) / In Progress(active) / Done(done)` with generated positions (`a0`, `a1`, `a2`, `a3` via `generateNKeysBetween(null, null, 4)`); emit nothing to activity (activity is task-scoped).
- `update`: name/description/color/key. **Changing `key` is disallowed after creation** in v0.1 (task identifiers `KEY-n` are shown and linked; avoiding redirects/aliases). `409` on version mismatch.
- `archive/unarchive`: sets `archived_at`; archived projects are read-only: all task/status mutations in them throw `409 project_archived`.
- `delete`: **not exposed in MVP** (archive only) to prevent accidental data loss; hard delete is an admin CLI operation.
- `list`: ordered by `name`; filter `archived=false` default; includes `taskCount` and `openTaskCount` via one grouped query (not N+1).
- Task numbering: `UPDATE project SET next_task_number = next_task_number + 1 WHERE workspace_id = $w AND id = $1 RETURNING next_task_number - 1` inside the creating transaction. This row lock serialises creates per project (acceptable: creates are low-frequency per project), guarantees gap-free-on-success numbering; rollbacks do roll the counter back with the transaction. Bulk operations (import) allocate a range in one statement (`next_task_number = next_task_number + n`).

### 4.4 Task service

**Repeating tasks (beyond the MVP, TEST-PLAN S53).** `task.repeat` (migration 0005) is `daily`, `weekly`, `monthly`, `yearly` or null. When a move takes a repeating task from an open category into a done one, the same transaction adds the next one in the project's first status: same title, description, priority, labels and assignee, its live subtasks copied open in board order (their due dates moved on by the same repeat), due date from `nextDueDate` in `src/shared/domain/repeat.ts` (from the due date, or from today when there was none; month ends clamp), and the repeat; the completed task's repeat is cleared and a `task.repeated` history entry names the next one. The first status's column lock is taken with the move's columns, in the global order. Status-wide completions (a status becoming done, a status deleted with its tasks moved) do not repeat. Upcoming is `GET /tasks/upcoming?today=&days=` (S50), open tasks due by `today + days` in active projects, served by `task_due_idx`.

**Built in M2 (step 5, ahead of sign-in)**: `services/task.service.ts` over `data/queries/tasks.ts`. Choices the text leaves open: list pages use an offset cursor (`parseOffsetCursor`, shared with the browser store) with a stable order ending in the id, not keyset cursors yet, so a task added between two page loads can shift a page by one; keyset cursors for the sorts that need them stay on the list for the performance step with the EXPLAIN checks (R25). A task's labels keep their chosen order (`task_label.ordinal`, migration 0002). Until members exist, the only valid assignee is the actor, as in the demo. `"today"` for due filters is the caller's, else the server's local date, until workspaces have a time zone. `Undo` of a delete is `restoreTask`. Moves lock the task row, then the source and target columns in id order, which is what keeps opposite moves from deadlocking (S23-02).

**Create** (`POST /tasks`):

1. Load the project scoped by `workspace_id` (must exist, not archived). The numbering `UPDATE` in step 4 takes its row lock.
2. Validate `statusId` belongs to project; default to the first status by position if omitted.
3. If `parentId`: parent must exist, same project, not deleted, and `parent.parent_id is null` (depth <= 1). Subtask status defaults to the project's first status.
4. Allocate `number` (4.3).
5. Take the target column's advisory lock (global lock order, below), then append to the end of the column: `generateKeyBetween(lastPositionInColumn, null)`. Holding the lock prevents two concurrent creates from producing identical keys (R26).
6. `assigneeId` must be a member of the workspace (`membership` lookup).
7. Insert; set `labels` via `task_label` (all label ids must belong to workspace; max 20).
8. Emit `task.created`.

**Global lock order (R26).** Every operation that takes more than one lock follows the same order: (1) the project row (task numbering, status create), (2) per-column advisory locks `pg_advisory_xact_lock(hashtextextended(workspace_id || ':' || status_id, 0))` in ascending key order, (3) task rows (`for update`). Creates, moves, status reorder/delete and renormalisation all follow it, so no two operations can wait on each other in a cycle.

**Update** (`PATCH /tasks/{id}`): partial schema (`title`, `description`, `priority`, `assigneeId`, `dueDate`, `labelIds`, `statusId`) plus `textVersion`, which is **required only when `title` or `description` is present** (R2). Only text fields are optimistically locked; all other fields are last-write-wins. Execution (both shapes may run in one transaction when a patch mixes fields):

```sql
-- text edit: guarded by text_version, which only this statement bumps
update task set title = $2, description = $3, text_version = text_version + 1, updated_at = now()
where workspace_id = $w and id = $1 and text_version = $tv and deleted_at is null
returning *;

-- non-text edit: no version check, no text_version bump
update task set priority = $2, assignee_id = $3, due_date = $4, updated_at = now()
where workspace_id = $w and id = $1 and deleted_at is null
returning *;
```

A text edit that updates zero rows -> re-select: not found -> `404`; found with a different `text_version` -> `409 version_conflict` (the response includes the current task so the client can reconcile). Dragging a card or changing its priority while the editor is open therefore never causes a conflict. A status change via PATCH is routed to the same code as `move` and appends the task to the end of the target column (so ordering, locks and `completed_at` are handled once). Emits one `task.updated` event containing a field-level diff (only changed fields).

**Move** (`POST /tasks/{id}/move`, body `{ statusId, beforeId?: uuid|null, afterId?: uuid|null }`):

```
Semantics: place the task between `afterId` (the task that will be above it) and `beforeId` (the task that will be below it) in column `statusId`. Either may be null (top/bottom). Both null = move to an empty column (or append).
```

Algorithm (one tx):

1. **Lock order (R4), always the same to prevent deadlocks**: (a) per-column advisory locks `pg_advisory_xact_lock(hashtextextended(workspace_id || ':' || status_id, 0))` for the source and target columns, acquired in ascending key order; (b) then `select ... from task where workspace_id = $w and id = $id for update`. Status reorder/delete and renormalisation take the same column locks first. Moves into different columns of the same project still run in parallel.
2. Validate status/project; reject if task deleted.
3. Fetch neighbours' positions: `afterPos`, `beforePos` (each must be in target column, not deleted; if a referenced neighbour moved away concurrently, ignore that bound and fall back to "nearest valid neighbour": re-query the column ordered by `(position, id)` and clamp). 
4. If `afterPos` and `beforePos` both present and `afterPos >= beforePos` (stale or duplicate keys) -> **renormalise the column**: the column advisory lock from step 1 is already held, so update the rows ordered by `(position, id)` with fresh keys from `generateNKeysBetween(null, null, n)`, then recompute neighbours. Renormalisation is rare (logged at `warn`) and capped at 5,000 rows per column; above that it is done by the background job instead.
5. `newPos = generateKeyBetween(afterPos ?? null, beforePos ?? null)`.
6. `update task set status_id, position, updated_at, completed_at = (case by category) ...`. No version is read or bumped (R2).
7. Emit `task.moved` (from status, to status; position changes are not logged individually if the column is unchanged).
8. Return the updated task. Moves are last-writer-wins by design: reordering rarely conflicts meaningfully, and optimistic rejection would be noisy. `text_version` is untouched, so an open editor stays valid.

Ties: ordering is always `order by position, id`, so identical keys (possible only via a bug or import) remain deterministic.

**Delete** (`DELETE /tasks/{id}`): soft delete the task and its subtasks (`deleted_at = now()` where `workspace_id = $w and (id = $id or parent_id = $id)`); emit `task.deleted`. Deleted tasks are excluded from all lists; restore is post-v0.1; the maintenance runner purges them after `SOFT_DELETE_RETENTION_DAYS` (default 30), or the CLI does.

**List** (`GET /tasks`): query schema

```
projectId (required)  statusId? priority[]? assigneeId? (uuid|"me"|"none") labelId[]?
dueBefore? dueAfter? overdue? (bool)  q?  parentId? (uuid, or "none" for top-level only; default "none", so subtasks appear only under their parent)
sort? ("board"|"updated"|"due"|"created"|"priority", default "board")  dir? ("asc"|"desc")
limit? (1..200, default 50)  cursor?
```

- `q`: `search @@ websearch_to_tsquery('simple', $q)` OR `title ilike '%' || $q || '%'` (trigram index), ranked results only when `sort=relevance` (post-MVP; MVP orders by chosen sort).
- `sort=board` (R3) orders by `(status.position, task.position, task.id)` via a join on `status`; with a `statusId` filter it reduces to `(position, id)` and uses `task_board_idx`. Raw `position` is never a sort key on its own, because positions are only comparable within one status. Drag-reordering in the UI is allowed only under `sort=board`.
- Keyset pagination: cursor encodes `{ sort, dir, last: <sort value(s)>, id }` as base64url JSON; a hash of the filter set is embedded and verified so a cursor is rejected (`400 invalid_cursor`) if reused with different filters. Nullable sort keys (`due`) use `nulls last` with an explicit null-aware keyset predicate.
- Response item = `Task` DTO with embedded `labels: Label[]` (single `array_agg` join or batched second query; no N+1), `subtaskCount`, `subtaskDoneCount`.

**Board** (`GET /projects/{id}/board`, R31): accepts the same filters as `GET /tasks` plus `perColumn` (default 30, max 100) and returns `{ columns: [{ statusId, count, tasks, nextCursor }] }` for every status in one request: one lateral-join query for the first page of each column and one grouped count. "Load more" in a column uses `GET /tasks?statusId=...&cursor=...`. Counts and cards exclude deleted tasks and subtasks.

**Counts** (`GET /tasks/counts?by=status|priority`, added in M1.5 step 3 for list groups): accepts the same filters as `GET /tasks`, including `statusIds` (any of several statuses), and returns `{ [statusId or priority]: count }` from one grouped count; groups with no tasks are left out.

Subtasks never appear as board cards. They keep a status (for completion) and a position in their status column, but in v0.1 they are listed under their parent ordered by `number`.

**Project counts**: `GET /projects?include=counts` adds `taskCount` and `openTaskCount` (one grouped query). Only the project index page requests them; the sidebar never does (R31).

### 4.5 Status service

- `create`: appended (`generateKeyBetween(lastPosition, null)`) under the project row lock; max 20 per project.
- `update`: name/category; version-checked. Changing `category` recomputes `completed_at` for tasks in that status in one statement.
- `reorder`: `POST /projects/{id}/statuses/reorder` body `{ statusId, afterId?, beforeId? }` same semantics as task move.
- Tasks: `POST /tasks/{id}/restore` undoes a soft delete (the Undo in the UI's notification): it restores the task and the subtasks deleted with it (same `deleted_at`) and records `task.restored`. The browser store has done this since QA round 1.
- `delete` (the browser store implements the same rules since M2.5 step 2, codes `last_status` and `too_many_tasks`): body requires `moveTasksTo: statusId`; one tx moves all tasks **including soft-deleted ones** (they still reference the status through the foreign key; R24), appending and preserving relative order via fresh keys, then deletes. A project must retain at least one status, so deleting the last one is rejected. Because activity is task-scoped, each moved task gets a `task.moved` entry with `reason: "status_deleted"`. Bounded to 1,000 live tasks (soft-deleted ones don't count); above that, reject with `409 too_many_tasks` and instruct the user to move tasks in batches. Status reorder and delete take the column advisory locks of every column involved, in ascending key order (R4).

### 4.6 Label service

CRUD, workspace-scoped, unique case-insensitive name (`409 label_exists`); edits carry the label `version` (`409 version_conflict`), and the list can include each label's count of live tasks (`?counts=1`, used by the labels manager; the browser store does the same since M2.5 step 1). Members may create, edit and delete labels (R35). Deleting a label cascades `task_label` rows (activity records of past label changes keep the label *name* in the payload, not only the id). `PUT /tasks/{id}/labels` replaces the set (idempotent; emits one `task.updated` with `labels` diff).

### 4.7 Activity

Event types and payloads (discriminated union in `src/shared/activity.ts`):

| type | payload |
|---|---|
| `task.created` | `{ title }` |
| `task.updated` | `{ changes: { field: { from, to } } }` (fields: title, description (hash/length only, not full text), priority, assigneeId (+ names), dueDate, labels (names added/removed)) |
| `task.moved` | `{ fromStatus: {id,name}, toStatus: {id,name}, reason?: "status_deleted" }` |
| `task.deleted` | `{}` |

Names are snapshotted into the payload so history stays readable after renames/deletes. Descriptions are never copied wholesale into activity (size/privacy). `GET /tasks/{id}/activity` is keyset-paginated by `(created_at desc, id desc)`.

Retention (R15): `ACTIVITY_RETENTION_DAYS` (default 0 = keep forever) is applied by the maintenance runner (section 8). Security-relevant events (sign-in, failed sign-in, sign-out, setup, role changes, export, import) go to `audit_log`, not `activity`, and are written outside the request transaction where needed (a failed sign-in must be recorded even though the request fails).

### 4.8 Export

`GET /export` (owner/admin): streams `application/json` (Content-Disposition attachment). Implementation iterates tables in keyset batches of 500 and writes incrementally (no full in-memory build):

```json
{
  "schemaVersion": 1,
  "exportedAt": "...", "app": { "version": "0.1.0" },
  "workspace": {...},
  "members": [...],
  "projects": [...], "statuses": [...], "labels": [...],
  "tasks": [...], "taskLabels": [...], "activity": [...]
}
```

Runs in a read-only `REPEATABLE READ` transaction to get a consistent snapshot. Passwords/sessions are never exported. Rate-limited (1 per minute per workspace). Very large exports hold a snapshot for their duration and so delay vacuum; the CLI export is recommended above 1 million rows.

**Import (R16, M3)**: `workspace:import --file export.json` (admin CLI; HTTP endpoint later) loads an export into an **empty** workspace. It accepts current and older `schemaVersion`s through versioned upgrade functions, keeps the original ids (namespaced by the target `workspace_id`, so primary keys cannot collide), remaps users by email (unknown users become placeholder members), allocates task numbers by range, runs in batches of 1,000 rows inside one transaction, and verifies row counts at the end. Export, then import into a fresh instance, is a CI round-trip test.

**From the demo (exploratory round 2)**: the demo writes the same document from the browser's data (`src/client/local/demo-export.ts`, with the format shared from `src/shared/export-format.ts`), filling the columns the browser does not keep (creators, when statuses and labels were created) and leaving out the workspace's name, so importing it keeps the receiving workspace's own name; the import now sets name and time zone independently. An integration test loads a demo export and exports it again (S45-02).

### 4.9 Members and invitations (M2.5)

**Built in M2.5 (2026-11-10):** as below, with these choices. Links are for the admin or member role (one owner, set at first-run setup); the API returns the link's path (`/invite/<token>`) and the page adds its own address, so `PUBLIC_URL` is not needed. Joining makes a new person (an email already in use is `409 email_taken`); joining while signed in waits for multi mode, where one person can belong to several workspaces. The owner cannot be demoted or removed (`409 last_owner`); ownership transfer and the audit events wait for the audit log. Removing a member also ends their sessions. One permission table (`src/shared/domain/permissions.ts`) is checked for every signed-in route through `src/server/http/route-permissions.ts`, whose test fails for a route without an entry; screens use the same table to leave out what a role cannot do. A task's assignee must be a member (`validation_failed`, `not_a_member`).


- `POST /invitations { role }` (admin+): creates a random 32-byte token, stores only its SHA-256 hash, expiry `INVITE_TTL_HOURS`, and returns the link `PUBLIC_URL/invite/<token>` **once**. `GET /invitations` lists pending ones (no tokens); `DELETE /invitations/{id}` revokes.
- `GET /invite/{token}/status` (public, rate-limited per IP): `{ valid, workspaceName, role }` or a generic invalid result (`410 invite_invalid` covers unknown, expired, revoked and used, so tokens can't be probed).
- `POST /invite/{token}/accept { email, password, name }` or, when signed in, an empty body. One transaction: lock the invitation row (`for update`), check it is still valid, create the user through the auth library if needed, insert the membership with the invitation's role, set `accepted_by/accepted_at`. A second accept gets `410`.
- `GET /members` (member+), `PATCH /members/{userId} { role }` and `DELETE /members/{userId}` (admin+). The owner cannot be demoted or removed except by an ownership transfer (owner only); the last owner can never be removed (`409 last_owner`). Removing a member keeps their tasks and comments; assignments are cleared.
- Audit events: `member.invited`, `member.joined`, `member.role_changed`, `member.removed`.

### 4.10 Comments (M2.5)

- `GET /tasks/{id}/comments` (keyset by `created_at, id`), `POST /tasks/{id}/comments { body }`, `PATCH /comments/{id} { body }` (author only), `DELETE /comments/{id}` (author, or admin+ via `comment.moderate`): soft delete; the timeline shows "comment deleted".
- Bodies are markdown rendered by the same sanitiser as descriptions. Edits are last-write-wins (single author). An `edited` marker comes from `updated_at > created_at`.
- Comments are not copied into `activity`; the client merges both streams into one timeline. Purged with their task.

---

## 5. Authentication and tenancy

### 5.1 Auth integration

**Built in M2 step 3 (2026-11-10), in-house (ADR 0009 amended):** `src/server/auth/` holds the password hashing (scrypt, N=2^15 r=8 p=3, cost stored in the hash; a decoy hash for unknown emails), tokens (32 random bytes; SHA-256 at rest), the cookie (`opentrack_session`, HttpOnly, SameSite=Lax, host-only, Secure on HTTPS or behind a trusted proxy that says so, 30 days), the setup token (section 4.2; printed by `scripts/start.mts` and on the first request), `accounts.ts` (setup, sign-in, the session lookup with its once-a-day sliding expiry, sign-out, password change ending other sessions) and `sessionAuthenticator`. Routes: `GET /setup/status`, `POST /setup`, `POST /auth/sign-in`, `POST /auth/sign-out`, `PUT /me/password`. `AUTH_SECRET` is not needed: nothing is signed. Sign-in limits (5.4) count tries per email, plus per address only behind a trusted proxy, because without one the address in `X-Forwarded-For` is whatever the client sent. The first owner takes the single-user stand-in's id, so an instance used before sign-in keeps its assignments and history. The text below is the original plan for Better Auth.


- `server/auth/auth.ts` configures Better Auth with the Drizzle adapter, email+password enabled, `emailVerification` disabled, `signUp` disabled by default (setup flow and admin invites create users), session expiry 30 days sliding with 1-day update age, cookie `HttpOnly; SameSite=Lax; Secure (if https)`, secret from `AUTH_SECRET`, trusted origins from config.
- **M2 spike (must complete before schema freeze)**: (a) confirm the library's current API/schema generation; (b) configure UUID user ids if supported, else use `text` ids and type FK columns as `text`; (c) confirm password hashing algorithm and cost; (d) confirm session cookie behaviour behind proxies; (e) confirm emails are stored and compared lower-cased (normalise in our wrapper if the library doesn't), because `user.email` is the library's plain text column, not `citext`; (f) decide the session lookup (R28): the default is the library's `getSession` followed by one membership query. Exit criterion: an ADR with the chosen configuration. If the library is unsuitable, the fallback is a ~300-line in-house implementation (Argon2id via `@node-rs/argon2`, opaque random session tokens hashed at rest in a `session` table) behind the same `getSession`/`signIn`/`signOut` interface.
- `getSession(req)` returns `Principal { userId, email, name }` or `null`; no other module reads cookies.

### 5.2 Workspace resolution and context

```ts
async function buildContext(req): Promise<WorkspaceContext> {
  const host = effectiveHost(req);                          // X-Forwarded-Host only if TRUST_PROXY
  assertAllowedHost(host);                                  // single mode: PUBLIC_URL host or ALLOWED_HOSTS (R33)
  const wsId = config.mode === "single"
    ? await getOnlyWorkspaceId()                            // cached in-process after first read
    : await resolveHostToWorkspaceId(host);                 // cached, TTL 15 s: host -> id mapping ONLY
  if (!wsId) throw new NotFound();
  const principal = await getSession(req);                  // auth library API (R28); may use its signed cookie cache
  if (!principal) throw new Unauthenticated();
  const m = await loadMembership(wsId, principal.userId);   // ONE query, always fresh: workspace.status + membership.role
  if (!m || m.workspaceStatus !== "active") throw new NotFound();
  return { workspaceId: wsId, userId: principal.userId, role: m.role, requestId };
}
```

Multi mode host rules: `{slug}.BASE_DOMAIN` maps to a `subdomain` domain row created with the workspace; custom domains require `verified_at` (DNS TXT challenge, M5). Session cookies are host-only, so a user signs in separately per workspace host; this is deliberate isolation and avoids cross-subdomain cookie risks. Certificates for subdomains (wildcard via DNS-01) and custom domains (on-demand TLS with an "ask" endpoint, `GET /api/v1/internal/domain-allowed?domain=`, reachable only from the proxy network) are the operator's proxy configuration (R18). The identity model (global vs per-workspace users) is decided in ADR 0016 before M5 (R17).

### 5.3 CSRF / origin checks (`assertSameOrigin`)

For unsafe methods: require `Sec-Fetch-Site` in (`same-origin`, `none`) **or**, when absent, `Origin` host equal to the effective host. Requests with neither header from a browser context are rejected; non-browser clients (API tokens, later) authenticate with `Authorization: Bearer` and are exempt from cookie-CSRF checks because they carry no ambient credentials.

**Host validation (R33).** In single mode, every request's effective host must equal the `PUBLIC_URL` host or one of `ALLOWED_HOSTS`; anything else gets `421 host_not_allowed` before any other processing. This blocks DNS-rebinding attacks against instances on private networks. `/healthz` and `/readyz` are exempt so orchestrators can probe `127.0.0.1`. In multi mode, unknown hosts already resolve to no workspace (`404`).

### 5.4 Rate limits (in-process token buckets)

| Bucket | Key | Limit |
|---|---|---|
| `auth` (sign-in, setup) | IP + normalised email | 10 / 10 min, then 429 with `Retry-After`; successful logins do not reset the IP bucket |
| `auth-ip` (sign-in, setup, invite status/accept) | IP | 50 / 10 min across all emails and tokens (limits password spraying and token probing; R33) |
| `write` | user | 120 / min |
| `read` | user | 600 / min |
| `export` | workspace | 1 / min |

State is per-instance (documented limitation: N replicas allow up to N times the limit). Buckets live in a bounded LRU map (at most 50,000 keys, idle keys evicted after 15 minutes) so the limiter cannot leak memory under scanning traffic. In multi mode, expensive endpoints (export, search) are additionally keyed by workspace. An interface (`RateLimiter`) allows a Postgres or Redis implementation later. Client IP uses `X-Forwarded-For` only when `TRUST_PROXY=true` (rightmost-trusted-hop logic).

---

## 6. API contract details

### 6.1 Shared schemas (excerpt, `src/shared/`)

```ts
export const Priority = z.number().int().min(0).max(4);
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const Task = z.object({
  id: z.string().uuid(), key: z.string(),                 // key = "WEB-12" (derived)
  projectId: z.string().uuid(), number: z.number().int(),
  title: z.string(), description: z.string(),
  statusId: z.string().uuid(), priority: Priority,
  assigneeId: z.string().nullable(), parentId: z.string().uuid().nullable(),
  dueDate: IsoDate.nullable(), position: z.string(),
  labels: z.array(Label), subtaskCount: z.number(), subtaskDoneCount: z.number(),
  textVersion: z.number().int(), createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  completedAt: z.string().datetime().nullable(),
});
export const CreateTaskInput = z.object({
  projectId: z.string().uuid(), title: z.string().trim().min(1).max(500),
  description: z.string().max(50000).default(""), statusId: z.string().uuid().optional(),
  priority: Priority.default(0), assigneeId: z.string().nullable().optional(),
  parentId: z.string().uuid().nullable().optional(), dueDate: IsoDate.nullable().optional(),
  labelIds: z.array(z.string().uuid()).max(20).default([]),
}).strict();
export const UpdateTaskInput = CreateTaskInput.omit({ projectId: true, parentId: true }).partial()
  .extend({ textVersion: z.number().int().optional() }).strict()
  .refine(i => (i.title === undefined && i.description === undefined) || i.textVersion !== undefined,
          { message: "textVersion is required when editing title or description", path: ["textVersion"] });
```

All input schemas are `.strict()` (unknown keys rejected, preventing mass-assignment). The `key` field and `position` are server-controlled outputs; clients treat `position` as opaque.

### 6.2 Error model

```json
{ "type": "https://<docs>/errors/validation_failed", "title": "Validation failed",
  "status": 422, "code": "validation_failed", "requestId": "…",
  "errors": [ { "path": "title", "message": "Required" } ] }
```

| code | HTTP | Meaning |
|---|---|---|
| `unauthenticated` | 401 | No/expired session |
| `forbidden` | 403 | Authenticated but not allowed |
| `not_found` | 404 | Missing or not visible (including other tenants) |
| `validation_failed` | 422 | Schema failure (`errors[]`) |
| `bad_request` | 400 | Malformed JSON, invalid cursor |
| `version_conflict` | 409 | Stale `textVersion` on a task text edit, or stale `version` on a project/status/label edit (`current` resource included) |
| `key_taken` / `label_exists` / `status_name_taken` | 409 | Uniqueness |
| `project_archived` | 409 | Mutation on archived project |
| `setup_completed` | 409 | Setup already done |
| `invalid_setup_token` | 403 | Wrong token |
| `too_many_tasks` | 409 | Bulk operation bound |
| `last_owner` | 409 | Would leave the workspace without an owner |
| `invite_invalid` | 410 | Invite unknown, expired, revoked or already used (one code for all, so tokens can't be probed) |
| `host_not_allowed` | 421 | Request host not accepted in single mode (R33) |
| `rate_limited` | 429 | `Retry-After` set |
| `payload_too_large` | 413 | Body cap |
| `internal_error` | 500 | Logged with `requestId`; message generic |

Unexpected errors never leak SQL/stack details; unique-violation `23505` and FK `23503` Postgres errors are mapped to the specific 409s by constraint name.

### 6.3 Endpoint table (final MVP set)

| Method | Path | Auth | Request | Success |
|---|---|---|---|---|
| GET | `/setup/status` | public | - | 200 |
| POST | `/setup` | setup | `SetupInput` | 201 + session |
| GET | `/me` | user | - | 200 `{ user, workspace, role }` |
| PATCH | `/workspace` | owner/admin | `{ name }` | 200 |
| GET | `/projects` | user | `?archived&include=counts&limit&cursor` | 200 page |
| POST | `/projects` | admin+ | `CreateProjectInput` | 201 |
| GET | `/projects/{id}` | user | - | 200 (includes statuses) |
| PATCH | `/projects/{id}` | admin+ | `UpdateProjectInput` | 200 |
| POST | `/projects/{id}/archive`, `/unarchive` | admin+ | - | 200 |
| GET | `/projects/{id}/board` | user | task filters, `perColumn` | 200 `{ columns: [{ statusId, count, tasks, nextCursor }] }` |
| POST | `/projects/{id}/statuses` | admin+ | `CreateStatusInput` | 201 |
| PATCH | `/statuses/{id}` | admin+ | `UpdateStatusInput` | 200 |
| POST | `/projects/{id}/statuses/reorder` | admin+ | `MoveInput` | 200 |
| DELETE | `/statuses/{id}` | admin+ | `{ moveTasksTo }` | 204 |
| GET | `/tasks` | user | filters | 200 page |
| POST | `/tasks` | member+ | `CreateTaskInput` | 201 |
| GET | `/tasks/{id}` | user | - | 200 (also accepts `KEY-12` form via `/tasks/by-key/{key}`) |
| PATCH | `/tasks/{id}` | member+ | `UpdateTaskInput` | 200 |
| POST | `/tasks/{id}/move` | member+ | `MoveTaskInput` | 200 |
| DELETE | `/tasks/{id}` | member+ | - | 204 |
| PUT | `/tasks/{id}/labels` | member+ | `{ labelIds }` | 200 |
| GET | `/tasks/{id}/activity` | user | `?limit&cursor` | 200 page |
| GET/POST | `/tasks/{id}/comments` | user / member+ | `?limit&cursor` / `{ body }` | 200 page / 201 (M2.5) |
| PATCH/DELETE | `/comments/{id}` | author; delete also admin+ | `{ body }` / - | 200 / 204 (M2.5) |
| GET | `/members` | user | - | 200 (M2.5) |
| PATCH/DELETE | `/members/{userId}` | admin+ | `{ role }` / - | 200 / 204 (M2.5) |
| GET/POST | `/invitations` | admin+ | - / `{ role }` | 200 / 201 with the link, shown once (M2.5) |
| DELETE | `/invitations/{id}` | admin+ | - | 204 (M2.5) |
| GET | `/invite/{token}/status` | public | - | 200 or 410 (M2.5) |
| POST | `/invite/{token}/accept` | public or user | `{ email, password, name }` or empty | 201 + session (M2.5) |
| GET/POST/PATCH/DELETE | `/labels`, `/labels/{id}` | user (members manage labels; R35) | | |
| GET | `/export` | admin+ | - | 200 stream |
| GET | `/healthz`, `/readyz`, `/version`, `/openapi.json` | public | | 200 |
| GET | `/theme.css` (outside `/api`) | public | - | 200 `text/css`: contents of `THEME_FILE`, or an empty stylesheet; read once at boot, `Cache-Control: no-cache` with an ETag |

Auth endpoints are served by the auth library under `/api/auth/*` (sign-in, sign-out, session); they are wrapped by the same rate limiter and origin check.

Stability (R19): `/api/v1` is **explicitly unstable until the project declares 1.0**. Responses carry `X-API-Stability: unstable`, and breaking changes are listed in the changelog.

### 6.4 OpenAPI generation

A build script (`scripts/openapi.ts`) walks a registry that each `route()` call populates (method, path, schemas, auth, status) and emits OpenAPI 3.1 JSON using `zod-to-openapi`-style conversion. A CI test fails if a route exists without registration or if the committed `docs/api/openapi.json` is stale.

---

## 7. Search design

- Query path as in 4.4. `to_tsvector('simple', ...)` is language-agnostic (works for Malayalam and other scripts as whitespace tokens) at the cost of no stemming; trigram `ilike` covers substring matches.
- `websearch_to_tsquery` gives safe user syntax (quotes, minus) with no injection risk; user input is passed only as bound parameters.
- Interface for later backends: `SearchProvider { search(ctx, query, filters, page): Promise<Page<TaskId>> }`; Postgres implementation now.
- Performance target: `q` query on 100k tasks in a workspace under 100 ms with both indexes (verified in the performance test).

---

## 8. Maintenance runner (v0.1) and job queue (later)

**Maintenance runner (R27, from M2).** Every replica runs a timer (`MAINTENANCE_INTERVAL_MIN`, default 15). On each tick it opens a transaction and calls `pg_try_advisory_xact_lock(727276)`; if another replica holds it, it does nothing. The lock is transaction-scoped, so it works behind PgBouncer. Tasks, each bounded in batch size and time so a tick never holds locks for long:

| Task | What it does |
|---|---|
| `purge-deleted` | Hard-deletes tasks and comments soft-deleted more than `SOFT_DELETE_RETENTION_DAYS` ago (cascades to activity, labels, comments) |
| `activity-retention` | When `ACTIVITY_RETENTION_DAYS > 0`, deletes older activity rows in batches |
| `renormalise` | Re-keys columns whose position keys exceed a length threshold, or that were too large (> 5,000 rows) for inline renormalisation (section 4.4), taking the column lock |
| `sessions` | Deletes expired sessions and invitations (through the auth library's API where it offers one) |

Operators who prefer cron set `MAINTENANCE_ENABLED=false` and run `cli maintenance:run` instead. Each run logs a summary line and updates a `maintenance_last_run` metric.

**Job queue (later).** pg-boss (schema `pgboss`) is introduced when work needs retries and fan-out: webhooks, email, imports from other tools. It is not part of v0.1.

---

## 9. Logging, metrics, tracing

- pino JSON; request log line on completion: `{ requestId, method, route (pattern, not raw path), status, durationMs, workspaceId, userId }`. Redaction list: `authorization`, `cookie`, `set-cookie`, `password`, `token`, request bodies.
- `/metrics` (when `METRICS_TOKEN` set): `http_request_duration_seconds{route,method,status}`, `db_pool_{total,idle,waiting}`, `app_info{version}`, `migrations_applied`. Cardinality bounded by using the route pattern.
- OpenTelemetry: auto-initialised only if standard `OTEL_*` env vars are present.

---

## 10. Build, container, CI/CD

### 10.1 Dockerfile (outline)

```
FROM node:22-alpine AS deps      -> npm ci
FROM deps AS build               -> npm run build (next build, standalone) ; npm run build:cli (esbuild bundle of src/server/cli)
FROM node:22-alpine AS runtime
  RUN adduser -D -u 10001 app ; ENV NODE_ENV=production
  COPY --from=build /app/.next/standalone ./ ; COPY .next/static ; COPY public ; COPY migrations ; COPY scripts
  USER app ; EXPOSE 3000
  HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
  CMD ["node", "server.js"]
```

Multi-arch via `docker buildx`. Image labels: OCI source/version/license (Apache-2.0). Read-only-root-filesystem compatible (writes only to `/tmp`).

### 10.2 CI workflows (GitHub Actions)

| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | PR, push main | install (cached) -> lint -> typecheck -> unit -> integration (Postgres service container) -> build -> e2e smoke (Playwright, `LocalRepository` mode + one HTTP run) |
| `nightly.yml` | schedule | full e2e, a11y, perf script, dependency/licence audit, OSV scan |
| `release.yml` | tag `v*` | build multi-arch image, scan (Trivy), generate SBOM, attest provenance, push GHCR, draft release notes |
| `dco.yml` | PR | verify `Signed-off-by` |

### 10.3 Scripts (`package.json`)

`dev` (needs Postgres), `dev:demo` (no database; `LocalRepository`), `build`, `build:demo` (static export), `build:cli`, `start`, `lint`, `typecheck`, `test`, `test:int` (needs `TEST_DATABASE_URL` or Docker), `test:e2e`, `db:up` (optional `docker compose up db`), `db:generate`, `db:migrate`, `db:seed` (dev data), `lint:migrations`, `cli` (admin CLI), `openapi`, `check:licenses`.

### 10.4 Local development and contributor workflow (R7)

| Tier | Needs | Commands |
|---|---|---|
| UI work | Node 22 only | `npm install && npm run dev:demo` (in-browser `LocalRepository`, seeded data) |
| Backend work | Node 22 + any Postgres 15+ | Set `DATABASE_URL`, then `npm run db:migrate && npm run dev` |
| Integration tests | Postgres 15+ reachable as `TEST_DATABASE_URL` (a role allowed to create databases), **or** Docker | `npm run test:int`: global setup creates `pm_test_<random>`, migrates it, runs the suites, and drops it. If `TEST_DATABASE_URL` is unset and Docker is available, Testcontainers starts Postgres instead; if neither, the suite fails fast with instructions. |

Integration tests are the `*.int.test.ts` files; `npm run test:int` runs them (`vitest.int.config.mts`), CI runs them against a Postgres service. How to get Postgres: Docker Desktop (`npm run db:up`, which starts the `db` service of `docker-compose.yml`: Postgres 17, user, password and database `opentrack`, bound to 127.0.0.1:5432 only; `npm run db:down` stops it, `docker compose down -v` also deletes its data) or the native installer for your OS. The owner uses **Docker Desktop** (decided; on Windows it needs WSL 2 and hardware virtualisation enabled). CI uses a Postgres service container and sets `TEST_DATABASE_URL`.

### 10.5 Deploys and version skew (R32)

- Every API response carries `X-App-Version`. The client compares it with its own bundle version and shows a "New version available - reload" banner when they differ; a failed chunk load triggers one automatic reload (LLD-frontend section 12).
- Rolling deploys run old and new replicas side by side. Expand/contract migrations (section 3.5) keep the schema compatible with both versions; a release that cannot satisfy this is marked "requires downtime" in its notes.
- All replicas must run the same image tag once a rollout completes; the Next.js build id is part of the image, so there is no cross-replica build mismatch within one tag.

---

## 11. Testing: concrete cases

**Unit**: ordering helpers (between/append/prepend/renormalise, equal keys); permission snapshot; env parsing (each invalid combination); cursor encode/decode + filter-hash mismatch; error mapping (23505 -> specific code); markdown sanitiser; rate limiter refill math.

**Integration (real Postgres via `TEST_DATABASE_URL`, section 10.4)**:

- Task create allocates sequential numbers under 20 concurrent creates (no duplicates, no gaps on success) and distinct position keys when they target the same column (R26).
- Concurrent `move` of the same task and of different tasks into the same slot: final ordering deterministic and complete (no lost/duplicated tasks).
- Deadlock test (R4): 200 iterations of concurrent moves A->B and B->A plus a forced renormalisation, with no `40P01` deadlock errors.
- Drag while editing (R2): move a task, then PATCH its title with the `textVersion` read before the move -> succeeds.
- Status delete when soft-deleted tasks still use that status -> succeeds; they are moved too (R24).
- Lock order (R26): concurrent creates, moves and a status delete in the same project for 200 iterations -> no `40P01` deadlocks.
- Query plans (R25): EXPLAIN of the list, board, by-id, activity and comment queries on a seeded database shows no sequential scan on `task`, `activity` or `comment`.
- Host validation (R33): wrong `Host` -> 421; `/healthz` with `Host: 127.0.0.1` -> 200.
- Invitations (M2.5): token single-use under concurrent accepts (exactly one 201); expired or revoked -> 410; the last owner cannot be removed.
- Maintenance runner: two replicas ticking at once -> exactly one does the work; purge removes only rows older than the retention.
- Text PATCH with stale `textVersion` -> 409 with the current task; two simultaneous title PATCHes -> exactly one succeeds; concurrent priority PATCHes -> both succeed (last write wins); a title PATCH without `textVersion` -> 422.
- Subtask rules: depth > 1 rejected; parent from other project rejected; deleting parent soft-deletes children.
- Status delete with `moveTasksTo`; deleting last status rejected; archived project rejects mutations.
- Keyset pagination: no dupes/skips under concurrent inserts; null-due ordering; cursor reuse with different filter -> 400.
- App-layer isolation (from M2): every `data/queries` function called with workspace A's context never returns or modifies workspace B's rows; per-endpoint cross-tenant matrix generated from the endpoint table.
- RLS (from M5, when enabled): with `app.workspace_id` unset, every table returns 0 rows; with workspace A set, B rows are invisible and un-insertable; the same matrix re-run with RLS on.
- Setup: two concurrent `POST /setup` -> exactly one 201, one 409; token enforcement.
- Migration: empty -> latest; previous-release dump -> latest.
- Export: round-trip count equality; no secrets present.

**Property tests** (fast-check): random sequences of move operations preserve the multiset of task ids per project and a strict total order on `(position, id)` within each column.

**E2E**: setup -> login -> create project -> create tasks -> drag to another column -> reload (persistence) -> filter -> delete -> export.

---

## 12. Admin CLI

`npm run cli -- <command>` (or `node cli.js` in the image):

| Command | Purpose |
|---|---|
| `migrate` | Run migrations then exit (for `RUN_MIGRATIONS=false` setups) |
| `user:create --email --name [--role]` | Create a user (prints one-time password or reads from stdin) |
| `user:reset-password --email` | Reset without email |
| `workspace:export --out file.json` | Export without HTTP |
| `workspace:import --file file.json` | Import an export into an empty workspace (R16) |
| `setup:token --rotate` | Issue a new first-run setup token if the logged one was lost (R12) |
| `maintenance:run [--task <name>]` | Run maintenance once (all tasks, or one of `purge-deleted`, `activity-retention`, `renormalise`, `sessions`); for cron when `MAINTENANCE_ENABLED=false` |
| `invite:create --role member` | Print a single-use invite link (headless setups) |
| `doctor` | Checks config, DB connectivity, migrations, effective host vs `PUBLIC_URL`, DB role flags, and RLS state (required only in multi mode from M5); prints remediation |

`doctor` output is referenced in the troubleshooting docs and the issue template.

---

## 13. Design review: edge cases and failure modes

| Scenario | Handling |
|---|---|
| Two replicas start with pending migrations | Advisory lock serialises; second finds nothing to do. |
| Migrations pointed at PgBouncer (transaction mode) | Session advisory lock could leak or not serialise; boot refuses when `DB_POOLED=true` without `DATABASE_URL_MIGRATE` (R10). |
| Concurrent moves across the same columns in opposite directions | Column advisory locks in ascending key order, before row locks; no deadlock (R4). |
| User drags a card while its drawer has unsaved text | Moves don't touch `text_version`; the text save succeeds (R2). |
| Tenant suspended or member removed while sessions are active | Workspace status and membership are read fresh per request; access ends on the next request (R18). |
| Runaway query from one tenant | `statement_timeout` cancels it; per-workspace rate limits on expensive endpoints (R11, R18). |
| Two creates append to the same column at once | Column advisory lock serialises them; keys are distinct (R26). |
| Status deleted while soft-deleted tasks reference it | Those tasks are reassigned too, so the foreign key never blocks the delete (R24). |
| DNS rebinding against a LAN instance | Host validation returns 421 (R33). |
| Browser holds an old bundle after a deploy | Version banner and one-time reload on chunk errors (R32). |
| Invite link leaked | Single-use, expiring, revocable; accepting it is audited; per-IP rate limit on status/accept. |
| App role is a superuser (RLS bypassed) | Only matters once RLS is enabled (M5): multi mode refuses to start; `doctor` flags it in both modes. |
| `PUBLIC_URL` mismatch behind proxy (cookies not set, CSRF failures) | `doctor` and boot log print effective origin; docs troubleshooting section. |
| User deleted while assigned to tasks | FK `on delete set null`; activity keeps names snapshotted. |
| Very large description paste | 50k cap -> 422; request body cap -> 413. |
| Drag-drop storms (many rapid moves) | Each move independent; server computes keys from neighbours; client serialises moves per task (section LLD-frontend 6.3). |
| Clock skew between replicas | Ordering never uses wall-clock; `updated_at` used only for display and sort-by-updated. |
| Timezones for `due_date` and "overdue" | `date` type. **For display and filters** the client passes its local date (`overdue=true&today=YYYY-MM-DD`). **For server-side features** with no browser involved (reports, automations, digests, later) "today" is computed in `workspace.timezone` (R34). |
| Connection pool exhaustion | `DB_POOL_MAX` bounded; requests wait with timeout (5 s) -> 503 `service_unavailable` + `Retry-After`; metrics expose waiting count. |
| Long-running export | Streaming + snapshot transaction; statement timeout raised for that tx only; export rate-limited. |
| Setup page exposed on fresh public instance | A setup token is always required (generated and logged at first boot if not configured) and deleted when setup completes (R12). |
| Multi mode: host header spoofing | `effectiveHost` trusts `X-Forwarded-Host` only with `TRUST_PROXY=true`; unknown host -> generic 404. |
| Task referenced by key (`WEB-12`) after project archived | Still resolvable (read-only). |
| Idempotent retries on flaky networks | Moves/PUTs are naturally idempotent; creates may duplicate until `Idempotency-Key` is implemented (the UI disables the submit button while pending as the MVP mitigation). |

---

## 14. M2 build sequence (backend, vertical slices)

1. Config + logger + `route()` wrapper + error model + health endpoints (+ tests).
2. DB client, `withWorkspaceTx`, migration runner (direct connection), initial schema with composite primary keys, RLS policies **authored but not applied**, migration lint, `doctor`.
3. Auth spike -> ADR -> auth module, `/setup`, `/me`, session handling, rate limit, CSRF.
4. Projects + statuses (services, queries, routes, tests).
5. Tasks: create/get/list(filter, cursor) -> update(textVersion) -> move(ordering, lock order) -> delete -> labels -> activity.
6. Board endpoint + project counts + maintenance runner and CLI + export + OpenAPI generation + contract-conformance suite shared with `LocalRepository`.
7. App-layer tenant-isolation matrix, concurrency and deadlock tests, property tests (the RLS run of the matrix is added at M5).
8. Dockerfile + compose + CI release pipeline (feeds M3).

**M2.5 sequence (team):** roles in the permission matrix -> invitations (create, status, accept, revoke) -> members (list, role change, remove, ownership transfer) -> comments -> audit events -> isolation and concurrency tests for the new endpoints -> import/export of `invitation` (pending ones are not exported) and `comment`.
