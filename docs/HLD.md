# High-Level Design (HLD)

Open-Source Project Manager. Status: **Draft v0.3** (revision log in section 21).

**How to read the design documents.** This HLD records **decisions and structure only**. Every detail (schema, endpoints, configuration, algorithms, screens) lives in exactly one place and is linked from here, never copied:

- [PLAN.md](../PLAN.md): scope, milestones, sequencing, estimates.
- [LLD-backend.md](LLD-backend.md): data model and SQL, services, API contract, configuration, operations.
- [LLD-frontend.md](LLD-frontend.md): screens, client state, drag-and-drop, demo build.
- [DESIGN.md](DESIGN.md): the design system: colours, type, spacing, icons, motion, component appearance, copy style, marketing site and brand.

If documents disagree, the LLDs win on design details and the PLAN wins on scope and timing. Diagrams use Mermaid (rendered natively by GitHub).

---

## 1. Purpose and scope

The architecture of an open-source, self-hostable project management application: its components, data, interfaces, deployment shapes, and cross-cutting concerns. Decisions are recorded as ADRs under `docs/adr/` (section 17).

### 1.1 Goals

| # | Goal | Architectural consequence |
|---|---|---|
| G1 | Apache 2.0: anyone may run, modify and redistribute it, including as a SaaS, without permission | No licensing server, no feature gating, no phone-home. Only permissively licensed dependencies. |
| G2 | The owner hosts nothing; operators host everything | One container image + Postgres. No required external service. Configuration via environment variables. |
| G3 | Customer data stays with the operator | Data only in the operator's Postgres (and, later, object store). No telemetry by default. Export and import. |
| G4 | Scalable | Stateless app tier, all state in Postgres, horizontal scale-out, partition-ready keys. |
| G5 | Capable of multi-tenant SaaS operation | Tenant (`workspace`) isolation designed in from day one; `single` and `multi` deployment modes. |
| G6 | Visible results early | UI built first against swappable data and navigation adapters; a static demo from the same code. |
| G7 | Survives without its original author | Boring tech, one language, strong CI, ADRs, a complexity budget, a low-friction contributor setup. |

### 1.2 Non-goals for v0.x

Real-time collaboration, Gantt/critical-path scheduling, native mobile apps, a plugin marketplace, built-in AI, email, billing for SaaS operators, an official hosted service. They are on the backlog (PLAN section 6); section 14 lists the hooks left for them.

---

## 2. Requirements

### 2.1 Functional

v0.1 = M1 + M2 + M2.5 + M3 (PLAN section 4).

| ID | Requirement | Milestone |
|---|---|---|
| F1 | First-run setup creates the owner and the workspace, protected by a setup token | M2 |
| F2 | Sign in / sign out with email and password | M2 |
| F3 | Projects: create, edit, archive | M1 |
| F4 | Tasks: title, markdown description, status, priority, due date, assignee, labels, subtasks | M1 |
| F5 | Per-project ordered statuses: four fixed defaults in M1, editable in M2.5 | M1 / M2.5 |
| F6 | List and Board views; drag to change status and order; non-drag "Move to…" alternative | M1 |
| F7 | Search and filters (text, status, priority, label, due date, assignee) | M1 |
| F8 | Task drawer, quick-add, core keyboard shortcuts (`c`, `/`, `Enter`, `Esc`) | M1 |
| F9 | Per-task activity history | M1 |
| F10 | Labels: pick or create inline (M1); full labels manager (M2.5) | M1 / M2.5 |
| F11 | Light/dark theme, responsive layout | M1 |
| F12 | Workspace export and import (versioned JSON) | M3 |
| F13 | Team: invite by single-use link (no email needed), members list, roles | M2.5 |
| F14 | Comments on tasks, shown in one timeline with activity | M2.5 |

### 2.2 Non-functional

| Area | Target (v0.1, one instance on 2 vCPU / 2 GB plus Postgres) |
|---|---|
| Performance | p95 API read < 150 ms, write < 250 ms at 100 concurrent users; a board with 500 tasks renders and drags smoothly. |
| Footprint | App + Postgres run comfortably on **1 vCPU / 1 GB RAM** (the cheapest VPS tier), and on a personal computer via Docker. |
| Scalability | Add app replicas without code changes; Postgres is the single scaling concern; cursor pagination everywhere. |
| Availability | App instances are disposable; `/healthz` and `/readyz` for orchestrators. |
| Security | OWASP ASVS level 1 baseline; secure defaults (section 11). |
| Privacy | No outbound network calls required; no telemetry unless an operator enables it. |
| Portability | Any host with Docker, or Node 22 + Postgres 15+. No cloud-specific APIs. |
| Maintainability | TypeScript `strict`; CI gates; ADRs; complexity budget (section 16). |
| Contributor experience | UI work needs only Node (demo mode, no database). Backend work needs any Postgres 15+; Docker optional. |
| Accessibility | WCAG 2.1 AA target; keyboard-operable drag-and-drop alternative; reduced motion respected. |
| Internationalisation | Strings externalised from M1; dates and numbers via `Intl`; works for non-Latin scripts. |
| Compatibility | Last two versions of evergreen browsers. |

### 2.3 Constraints and assumptions

- One developer builds v0.1, probably part-time; the community maintains it afterwards.
- **Target users are individual freelancers and small businesses** who want these features at low or zero cost. Many operators will **not** be developers, so installation must work from a step-by-step guide or a one-click template, and the app must run on the cheapest VPS or on the user's own computer.
- Postgres 15+ is an acceptable hard dependency.
- Apache 2.0 means nobody can be restricted from running it; no enforcement mechanism exists or is built.

---

## 3. System context

```mermaid
flowchart LR
  U[Users - browser] -->|HTTPS| RP[Reverse proxy / TLS<br/>operator-supplied]
  RP --> APP[PM App<br/>Next.js server]
  APP --> DB[(PostgreSQL)]
  APP -. later .-> OBJ[(S3-compatible or local disk<br/>attachments)]
  APP -. later .-> SMTP[SMTP<br/>email]
  APP -. later .-> IDP[OIDC / SAML IdP<br/>SSO]
  EXT[External tools] -. later: API tokens, webhooks .-> APP
  OP[Operator] -->|docker compose, env vars,<br/>backups, admin CLI| APP
```

Only the app and Postgres are required. TLS and the domain belong to the operator's proxy (Caddy, Traefik and nginx examples ship in the docs).

---

## 4. Architecture

### 4.1 Style

A **modular monolith**: one deployable Next.js application with strict internal module boundaries and one Postgres database. It is the cheapest shape to run, understand, fork and contribute to, and it still scales horizontally because the app is stateless. Microservices are rejected for v1 because their operational cost lands on self-hosters.

### 4.2 Layers and rules

```mermaid
flowchart TB
  subgraph Client [Browser]
    SCR[Feature screens<br/>route-agnostic]
    NAV[Navigation adapter<br/>Next router or hash router]
    Q[TanStack Query cache]
    RI[Repository interfaces]
    LA[LocalRepository<br/>demo mode]
    HA[HttpRepository<br/>/api/v1]
    SCR --> NAV
    SCR --> Q --> RI
    RI --- LA
    RI --- HA
  end
  subgraph Server [Next.js server - Node runtime]
    MW[Middleware<br/>security headers, CSP nonce, request id]
    RH[Route handlers /api/v1<br/>route wrapper: host check, auth, context, tx, errors]
    RSC[Server components<br/>shell + session check]
    SVC[Services<br/>rules, permissions, activity]
    DOM[shared/domain<br/>pure business rules]
    DAL[Data access<br/>workspace-scoped queries]
    MNT[Maintenance runner]
    MW --> RH --> SVC
    RSC --> SVC
    SVC --> DOM
    SVC --> DAL
    MNT --> DAL
  end
  LA --> DOM
  HA -->|JSON over HTTPS| MW
  DAL --> PG[(PostgreSQL)]
```

Rules, enforced by lint (import boundaries) and tests:

1. Client code never imports `src/server`. Server components and route handlers call services directly; the server never makes HTTP calls to itself.
2. Route handlers contain no business logic; they validate, build the request context, and call one service.
3. Only `src/server/data` talks to the database. Every data function takes a `WorkspaceContext`, and **every query on a tenant table filters on `workspace_id` first**, because composite primary keys lead with it (checked by a query-plan test).
4. Business rules live once, in `src/shared/domain` (ordering, subtask depth, completion, text-version checks), and are used by both the server services and the in-browser `LocalRepository`.
5. Feature screens are route-agnostic and use a navigation adapter, so the same screens run in the real app (Next.js router) and in the static demo (hash router).
6. Replaceable libraries (the auth library, the ORM) are imported in exactly one module each.

### 4.3 Repository layout

```
/
├── PLAN.md
├── docs/               HLD, LLDs, adr/, self-hosting/, api/
├── src/
│   ├── app/            Next.js routes: real app (page.tsx...) and demo entry (page.demo.tsx)
│   ├── components/     ui/ (design system), shell/
│   ├── features/       Screens and feature slices: projects, tasks, board, list, filters, labels, members, comments, settings
│   ├── client/         Repository interfaces, LocalRepository, HttpRepository, query keys
│   ├── lib/            Utilities; nav/ (navigation adapter); i18n; url-state
│   ├── server/         config, tenancy, auth, data, services, events, http, maintenance, cli
│   └── shared/         zod schemas, DTOs, error codes; domain/ (shared business rules)
├── migrations/         SQL migrations (checked in); rls/ (policies, enabled at M5)
├── docker/             Dockerfile, compose, proxy examples
└── e2e/                Playwright tests
```

A split into npm workspaces is deferred until a second consumer (CLI package, SDK) actually exists. Module details: LLD-backend section 1, LLD-frontend section 2.

### 4.4 Engineering principles: modular, SOLID, nothing hardcoded

SOLID is a review criterion for every change, applied through concrete structures rather than abstract layers:

| Principle | How the design applies it |
|---|---|
| **Single responsibility** | Route handlers only translate HTTP; services hold business rules; `server/data` holds SQL; `shared/domain` holds pure rules; `components/ui` only presents (no data fetching, no business logic); feature components compose UI pieces; screens compose features. |
| **Open/closed** | New behaviour is added by adding an implementation, not by editing callers: repository adapters, navigation adapters, storage drivers, search providers, mailers, rate limiters, event subscribers, route registration, templates and palette entries as data, translation catalogs, theme tokens. |
| **Liskov substitution** | Every implementation of an interface passes the same contract tests (repository conformance suite; one suite per driver interface), so they are interchangeable. |
| **Interface segregation** | Small interfaces per resource (`TaskRepository`, `LabelRepository`, ...) instead of one large client; components receive only the props they use. |
| **Dependency inversion** | Callers depend on interfaces. The UI depends on repository interfaces, never on `fetch`; services receive their dependencies (database, clock, id generator, event bus) from a composition root, so tests can substitute them. No dependency-injection framework: plain functions and explicit parameters. |

**Nothing hardcoded.** Each kind of value has exactly one home, and lint or tests enforce it:

| Kind of value | Single home | Enforced by |
|---|---|---|
| Colours, radius, shadows, fonts, motion, z-index | `src/theme/tokens.css` (runtime override: `THEME_FILE`) | Lint: no raw colour values or Tailwind palette classes elsewhere |
| User-visible text | Translation catalog (`messages/en.json`) | Lint rule on JSX string literals |
| Operator settings, limits, timeouts | Typed configuration (`server/config`) from environment variables | Config schema; no `process.env` outside `server/config` |
| Validation limits shared by client and server (title length, max labels...) | zod schemas in `src/shared` | Single import |
| Business defaults (default statuses, templates, category palette names) | Data files in `src/shared` (`domain/`, `templates/`, `palette.ts`) | Unit tests |
| Error codes and messages | `src/shared/errors.ts` + translation catalog | Type checks |

---

## 5. Technology choices

| Concern | Choice | Notes / alternatives rejected |
|---|---|---|
| Language | TypeScript (strict) | One language across the stack. |
| Web framework | Next.js (App Router), `standalone` output for the server, static export for the demo | Familiar to the owner and most contributors. No Vercel-only features (edge runtime, platform caches, skew protection). |
| Runtime | Node.js 22 LTS | |
| Package manager | npm | No extra tooling for contributors. |
| Database | PostgreSQL 15+ | The only required service. SQLite rejected: weak concurrency for SaaS operators, no RLS. |
| Data access / migrations | `pg` with parameterised, hand-written SQL; SQL migrations in the repo | SQL is the source of truth. Drizzle was planned and not adopted in M2 (ADR 0008); Prisma rejected (engine binaries complicate the image). |
| Contract | zod, with OpenAPI generated from the same schemas | One source for forms, API validation and docs. |
| Auth | In-house, behind `server/auth` (ADR 0009 amended) | The M2 spike chose the specified in-house design over Better Auth: Node's scrypt, hashed session tokens in Postgres, no new dependency. |
| UI | React, Tailwind CSS v4, our own shadcn-style components on Radix primitives (`radix-ui`), Phosphor icons, Geist fonts (self-hosted) | Owned component code; no runtime UI-kit lock-in. The shadcn CLI rejected (its `init` rewrites the theme source); Lucide rejected as the stock look; hosted fonts rejected (no outside requests). |
| Client data | TanStack Query | Caching, optimistic updates, retries. |
| Forms | react-hook-form + zod | Same schemas as the API. |
| Drag and drop | dnd-kit | Keyboard sensor available. |
| Ordering | `fractional-indexing` string keys | One-row update per move. |
| IDs | UUIDv7, generated in the app | Time-ordered, index-friendly, non-guessable. |
| Background work | Built-in maintenance runner (advisory-locked) + admin CLI; pg-boss only when a real queue is needed | No extra service or dependency for v0.1. |
| Search | Postgres full-text (`simple` config) + trigram | Language-agnostic; Elasticsearch rejected for v1. |
| Logging | pino, JSON to stdout | |
| Tests | Vitest (unit, integration against real Postgres via `TEST_DATABASE_URL`), Playwright (e2e) | Testcontainers only when Docker is present. |
| CI/CD | GitHub Actions; images to GHCR | |

---

## 6. Data architecture

```mermaid
erDiagram
  WORKSPACE ||--o{ MEMBERSHIP : has
  USER ||--o{ MEMBERSHIP : joins
  WORKSPACE ||--o{ INVITATION : issues
  WORKSPACE ||--o{ PROJECT : owns
  PROJECT ||--o{ STATUS : defines
  PROJECT ||--o{ TASK : contains
  STATUS ||--o{ TASK : "current status"
  TASK ||--o{ TASK : "parent of"
  USER ||--o{ TASK : "assigned to"
  WORKSPACE ||--o{ LABEL : owns
  TASK ||--o{ TASK_LABEL : tagged
  LABEL ||--o{ TASK_LABEL : tags
  TASK ||--o{ COMMENT : has
  TASK ||--o{ ACTIVITY : logs
  WORKSPACE ||--o{ WORKSPACE_DOMAIN : "hosts (multi mode)"
```

Decisions (SQL and rationale: LLD-backend section 3; behaviour: section 4):

- **Tenancy in every row.** Every tenant table has `workspace_id`, a composite primary key `(workspace_id, id)`, composite foreign keys that include `workspace_id`, and unique constraints that include it. A row cannot reference another tenant's row, and tables can later be partitioned or distributed by tenant.
- **Every query filters on `workspace_id` first** (section 4.2, rule 3).
- **Types.** UUIDv7 ids; `timestamptz` in UTC; due dates are plain `date`.
- **Ordering.** Fractional-index string keys within a status column; a move updates one row. Concurrency is controlled by per-column advisory locks taken in one **global lock order** (project row, then column locks in ascending order, then task rows), which rules out deadlocks.
- **Concurrent edits.** Only task text (title, description) is optimistically locked (`text_version`); other task fields are last-write-wins, so dragging never conflicts with editing. Projects, statuses and labels carry a simple `version`.
- **Deletion.** Tasks and comments are soft-deleted and purged by the maintenance runner after a retention period; project deletion is archive-only in the UI.
- **History.** `activity` is written in the same transaction as each task change; security events go to a separate `audit_log`.
- **Migrations.** Forward-only SQL, applied at boot under an advisory lock over a direct (non-pooled) connection; a CI lint blocks unreviewed destructive statements; upgrades require a backup first, and rollback means restoring it.
- **Portability.** Versioned JSON export and import of a whole workspace (M3).

---

## 7. Multi-tenancy

### 7.1 Modes

| | `DEPLOYMENT_MODE=single` (default) | `DEPLOYMENT_MODE=multi` |
|---|---|---|
| Workspaces | Exactly one, created at first-run setup | Many; created via sign-up or admin |
| Workspace resolution | The only workspace; the request host must match `PUBLIC_URL` | From the request host: subdomain of `BASE_DOMAIN` or a verified custom domain |
| Sign-up | Closed; new users join by invite link | Configurable |
| Status | v0.1 | M5 |

### 7.2 Isolation: shared database, shared schema, `workspace_id` column

Chosen over schema-per-tenant and database-per-tenant because it stays simple for self-hosters and scales to many small tenants. Three layers:

1. **Request layer** (from M2): a server-side route wrapper validates the host, resolves the workspace, checks the session through the auth library, and loads workspace status and membership in one query. The resulting `WorkspaceContext` is mandatory input to every service.
2. **Data-access layer** (from M2): every query helper adds `workspace_id`; the raw database client cannot be imported elsewhere; each transaction sets `app.workspace_id`.
3. **Database layer** (policies written in M2, **enabled at M5**): Postgres row-level security keyed on `app.workspace_id`, with a non-superuser app role. Multi mode is not supported before this is on and the tenant-isolation test matrix passes.

### 7.3 Decisions required before M5

1. **Identity model** (ADR 0016): global users with per-workspace membership (simple; can reveal whether an email has an account elsewhere), or per-workspace users (stronger isolation; one account per workspace).
2. **Domains and TLS**: wildcard certificates for subdomains (DNS-01) and on-demand TLS for custom domains at the operator's proxy, backed by an "is this domain allowed" endpoint.
3. **Propagation**: only the host-to-workspace mapping is cached (15 s); workspace status and membership are read fresh on every request, so suspension and role changes apply immediately.
4. **Per-tenant limits**: statement timeouts, per-workspace rate-limit keys on expensive endpoints, and caps on projects and tasks.

Billing, data residency and tenant support remain the SaaS operator's responsibility.

---

## 8. API

- REST over JSON at `/api/v1`, implemented as Next.js route handlers. The browser UI uses the same API as third parties (no private server actions for data).
- Request and response bodies are zod schemas in `src/shared`; OpenAPI 3.1 is generated from them.
- **Unstable until 1.0**: breaking changes are listed in the changelog; from 1.0, breaking changes need `/api/v2`.
- Errors use RFC 9457 `application/problem+json` with stable codes; no stack traces leave the server.
- Cursor pagination everywhere; explicit filter parameters; the board loads the first page of every column in one request.
- Concurrency as in section 6; idempotency keys are reserved for post-v0.1 integrations (the UI prevents double submits meanwhile).

Endpoints, schemas and error codes: LLD-backend section 6.

---

## 9. Authentication and authorization

- **Authentication** is in-house behind `server/auth` (decided at the M2 spike, ADR 0009 amended): scrypt password hashes that carry their own cost, opaque random session tokens stored as SHA-256 hashes, `uuid` user ids, lower-cased `citext` emails, and one query from session to membership (ADR 0021 amended). A library (for OIDC or SAML later) can come in behind the same interface.
- **Sessions** are server-side, in HttpOnly, `SameSite=Lax`, host-only cookies.
- **First-run setup** always requires a setup token (configured, or generated and printed once in the logs) and is serialised by an advisory lock.
- **Joining a workspace** (M2.5) uses single-use, expiring invite links whose tokens are stored hashed; no email is needed.
- **Request protections**: Origin / `Sec-Fetch-Site` checks on unsafe methods; Host validation in single mode (blocks DNS rebinding); rate limits per account+IP and per IP on authentication, per user on reads and writes.

Roles are per workspace; one `can()` function is the only place permission decisions are made.

| Action | owner | admin | member | guest (reserved) |
|---|---|---|---|---|
| Workspace settings | yes | yes | no | no |
| Transfer ownership, delete workspace | yes | no | no | no |
| Invite, change roles, remove members (not the owner) | yes | yes | no | no |
| Projects and statuses: create, edit, archive | yes | yes | no | no |
| Tasks: create, edit, move, delete | yes | yes | yes | no |
| Labels: manage | yes | yes | yes | no |
| Comments: write, edit/delete own | yes | yes | yes | no |
| Comments: delete others' | yes | yes | no | no |
| Export | yes | yes | no | no |
| Read everything in the workspace | yes | yes | yes | no |

Details: LLD-backend sections 4.1, 4.2, 4.9 and 5.

---

## 10. Frontend

- **Rendering**: a server-rendered shell performs the session check; interactive screens are client components using TanStack Query, so behaviour is identical with mock or real data.
- **Two adapter seams**: the repository (`LocalRepository` in the browser, `HttpRepository` against the API) and navigation (Next.js router, or a hash router for the static demo). Together they let M1 build the whole UI without a backend and publish a static demo from the same code.
- **URL is state**: view, filters, sort and the open task live in the URL.
- **Optimistic updates** for moves and field edits, with rollback; per-task queues serialise moves and text saves; only board columns are patched optimistically, and other cached views are invalidated.
- **UI system**: defined in DESIGN.md: a calm, document-like look (Notion/Linear-adjacent), one accent colour with ink primary buttons, a nine-colour category palette stored by name, Geist fonts, Phosphor icons, motion only as feedback, verified WCAG AA contrast, four states for every view, sentence-case copy, `t()` for all strings.
- **Phones**: list view by default, one board column at a time, full-screen task sheet with safe-area padding.
- **Deploy resilience**: the client detects version skew after a deploy and reloads safely.

Details: LLD-frontend.

---

## 11. Security

| Area | Design |
|---|---|
| Transport | TLS at the operator's proxy; HSTS only when `PUBLIC_URL` is HTTPS; forwarded headers trusted only with `TRUST_PROXY`. |
| Host | Single mode accepts only the `PUBLIC_URL` host (plus `ALLOWED_HOSTS`); health endpoints are exempt. |
| Headers | Nonce-based CSP for the server app; hash-based CSP for the static demo; `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`. |
| Input | zod validation at the route boundary, strict schemas (no mass assignment), parameterised queries. |
| Output | React escaping; a sanitising markdown renderer is the only place raw HTML is allowed. |
| AuthN/Z | Section 9; tenant isolation per section 7. |
| Secrets | Environment variables only; boot fails on missing or known-default secrets. |
| Abuse | Rate limits, request size limits, pagination caps, statement timeouts. |
| Supply chain | Committed lockfile, automated update PRs, audit/OSV and licence checks (permissive licences, plus SIL OFL for bundled fonts), pinned minimal non-root image, SBOM and provenance on releases. |
| Data | Passwords hashed by the auth library (Argon2id/scrypt); invite and setup tokens stored hashed; backups are the operator's duty (documented). |
| Disclosure | `SECURITY.md` with a private reporting channel. |
| Privacy | Nothing leaves the instance unless the operator configures it. |

Main threats considered: cross-tenant leakage (three isolation layers plus tests), session theft (cookie flags, CSP), XSS and injection (validation, sanitised markdown, CSP), takeover of a fresh instance (mandatory setup token), DNS rebinding (Host validation), credential stuffing and spraying (per-IP and per-account limits), denial of service (limits and timeouts).

---

## 12. Deployment and operations

### 12.1 Artifacts

- Container image `ghcr.io/<org>/<name>:<version>`: multi-stage, Next.js standalone output, non-root, health check on `/healthz`.
- Reference `docker-compose.yml`: app + Postgres (with volume) + optional Caddy for automatic HTTPS.
- `.env.example` documenting every setting. Later: Helm chart, compose profile with PgBouncer.

### 12.2 Configuration

Environment variables, validated at boot with readable errors. The settings every operator touches are `DATABASE_URL`, `PUBLIC_URL`, `AUTH_SECRET` and, behind a proxy, `TRUST_PROXY`. Full reference: LLD-backend section 2.

### 12.3 Topologies

```mermaid
flowchart LR
  subgraph A [A. Small team - single node]
    P1[Caddy] --> A1[app] --> D1[(postgres)]
  end
  subgraph B [B. Scaled - one organisation]
    LB[Load balancer] --> B1[app x N]
    B1 --> PB[PgBouncer] --> PG[(Postgres primary<br/>+ optional replica)]
  end
  subgraph C [C. SaaS operator - multi mode, M5]
    LB2[LB + wildcard / on-demand TLS] --> C1[app x N<br/>DEPLOYMENT_MODE=multi]
    C1 --> PB2[PgBouncer] --> PG2[(Managed Postgres + RLS)]
  end
```

### 12.4 Scaling model

- **App tier**: stateless; scale replicas freely; sessions live in Postgres, so no sticky sessions.
- **Database**: indexes and vertical scaling first, then PgBouncer, then read replicas for heavy reads (export, reports). **Connection budget**: replicas x pool size, plus admin and migration connections, must stay below `max_connections`; beyond about 8 replicas use PgBouncer in transaction mode, with migrations and any `LISTEN` connections going directly to Postgres. Every transaction has a statement timeout; idle transactions are cut off.
- **Partitioning path**: hash partitioning by `workspace_id` (large SaaS operators) and time partitioning of `activity` by range on its UUIDv7 `id` (time-ordered) are both compatible with the `(workspace_id, id)` primary key. Partitioning by `created_at` is not, because the partition key must be part of the primary key.
- **Hot paths kept cheap**: the board loads in one request; project task counts are computed only on the project index page, never for the sidebar.
- **Background maintenance**: a runner in every replica takes a transaction-scoped advisory lock so only one runs at a time (safe behind PgBouncer); the same tasks are available as CLI commands for cron.
- **Real-time (later)**: SSE fed by a pub/sub adapter: Postgres `LISTEN/NOTIFY` on a dedicated direct connection per replica (events carry ids only), or optional Redis. Until then, clients refetch on window focus.

### 12.5 Upgrades, backups and version skew

- Upgrade = backup, pull, restart; migrations run automatically, forward-only. Rolling back after a migration means restoring the backup. Release notes flag migrations that need downtime.
- Backups: `pg_dump` plus volume backup; JSON export is for portability, not backup. A restore drill is part of the M3 exit.
- Version skew: during rolling deploys old and new replicas coexist (expand/contract migrations keep both working), and browsers may hold old bundles; the client reloads once on chunk-load errors and shows a "new version available" banner when the API reports a different app version.

---

## 13. Observability

JSON logs with request id, workspace id, user id, route pattern, status and duration (no secrets or bodies); `/healthz` and `/readyz`; optional Prometheus `/metrics` behind a token; optional OpenTelemetry when its standard variables are set; an admin CLI with a `doctor` command for operators. Details: LLD-backend sections 9 and 12.

---

## 14. Extensibility (designed for, not built in v0.1)

| Extension | Hook designed in now |
|---|---|
| Webhooks and integrations | Services emit domain events through an in-process bus (activity is the first subscriber); an outbox table is added when webhooks arrive. |
| API tokens | The auth layer abstracts the "principal" (session user or token). |
| Mentions and notifications | Comments exist from M2.5; mentions parse comment bodies; notifications start in-app; a `Mailer` stays optional. |
| Custom fields | Room for a typed `custom` JSONB column plus a field-definition table; filters go through one query-builder module. |
| More views (calendar, timeline) | Views are screens over the same repository and navigation adapters; no view owns data. |
| Real-time | SSE plus pub/sub adapter (section 12.4). |
| Search backend | `SearchProvider` interface; Postgres implementation first. |
| File storage | `StorageDriver` interface (`local`, `s3`). |
| Auth providers | OIDC/SAML through the auth library behind `server/auth`. |
| Job queue | pg-boss when webhooks or email need retries; the maintenance runner stays for housekeeping. |
| Plugins | Not in v0.x; forks are the extension mechanism until the API and events stabilise. |
| i18n | Message catalogs per locale, contributed by the community. |

---

## 15. Testing strategy

| Level | Scope | Gate |
|---|---|---|
| Unit | Shared domain rules, permission matrix, config parsing, cursors, error mapping | PR |
| Component | UI pieces on `LocalRepository` | PR |
| Integration | Services and data against real Postgres (throwaway database per run); migrations from empty and from the previous release; concurrency (parallel moves, creates, drag while editing); query-plan checks | PR |
| Contract | Generated OpenAPI matches handlers; `LocalRepository` and `HttpRepository` pass one conformance suite (from M2) | PR |
| Tenant isolation | App-layer cross-tenant matrix from M2; the same matrix with RLS enabled at M5 | PR / multi-mode release gate |
| E2E | Setup, login, invite, projects, tasks, drag, filters, export; demo build deep link and refresh | PR smoke / nightly full |
| Accessibility | axe on all main screens | PR |
| Performance | 10k-task seed; p95 checks on list and board | Release |
| Security | Dependency, licence and container scans; ZAP baseline against the compose stack | Release |

Definition of done: schema and types, service and data code, tests, UI states, docs or ADR if a decision was made, changelog entry. Concrete cases: LLD-backend section 11, LLD-frontend section 14.

---

## 16. Build, release and governance

- **Branching**: feature branches off `main` (`<type>/<short-description>`, for example `feat/m1-board-view`), one feature or fix each, short-lived; merged into `main` only through a pull request with passing CI (plus one approval once co-maintainers exist); squash merges; branches deleted after merging. `main` is always releasable and gets branch protection against direct pushes as soon as GitHub allows it (public repository or paid plan). Details: `CONTRIBUTING.md`.
- **Commits**: DCO sign-off enforced; Conventional Commits for the changelog.
- **Versioning**: SemVer; `0.x` until the data model and API stabilise.
- **Release vs announcement**: v0.1 is tagged and published at M3; it is **announced publicly at M4**, once at least two maintainers exist.
- **Release pipeline**: tag, then multi-arch image build, full tests, scans, SBOM and provenance, push to GHCR, release notes.
- **Docs**: self-hosting guides, generated API reference, ADRs, a contributor guide where UI work needs no database. **Each design fact lives in one document**; others link to it.
- **Governance**: `GOVERNANCE.md` and `MAINTAINERS.md`, repository under a GitHub organisation, a trademark/name policy (Apache 2.0 grants no trademark rights).
- **Complexity budget**: any new infrastructure dependency or cross-cutting mechanism needs an ADR explaining why existing pieces don't suffice.

---

## 17. Architecture Decision Records

Each decision has its own record in [`docs/adr/`](adr/README.md): the context, the decision, its consequences and whether the code has it yet.

| ADR | Decision |
|---|---|
| [0001](adr/0001-apache-20-dco-instead-of-cla.md) | Apache 2.0; DCO instead of CLA; no permission mechanism for SaaS use |
| [0002](adr/0002-modular-monolith-on-nextjs-postgres-as.md) | Modular monolith on Next.js; Postgres as the only required service |
| [0003](adr/0003-shared-schema-multi-tenancy-with-workspaceid.md) | Shared-schema multi-tenancy with `workspace_id` |
| [0004](adr/0004-single-and-multi-deployment-modes.md) | `single` and `multi` deployment modes |
| [0005](adr/0005-ui-and-third-parties-share-the.md) | UI and third parties share the REST API; zod is the contract source |
| [0006](adr/0006-repository-adapter-seam-for-frontend-first-development.md) | Repository adapter seam for frontend-first development |
| [0007](adr/0007-fractional-indexing-for-ordering.md) | Fractional indexing for ordering |
| [0008](adr/0008-drizzle-forward-only-sql-migrations-at-boot.md) | Drizzle; forward-only SQL migrations at boot with an advisory lock over a direct connection |
| [0009](adr/0009-better-auth-behind-serverauth-with-a.md) | Better Auth behind `server/auth`, with a specified in-house fallback |
| [0010](adr/0010-postgres-for-search-and-later-pubsub.md) | Postgres for search and (later) pub/sub; Redis and Elasticsearch only as optional adapters |
| [0011](adr/0011-npm-as-the-package-manager.md) | npm as the package manager |
| [0012](adr/0012-composite-workspaceid-id-primary-keys-every.md) | Composite `(workspace_id, id)` primary keys; every query leads with `workspace_id` |
| [0013](adr/0013-text-only-optimistic-locking-textversion-other-task.md) | Text-only optimistic locking (`text_version`); other task fields last-write-wins |
| [0014](adr/0014-rls-policies-written-in-m2-enabled.md) | RLS policies written in M2, enabled at M5 with a non-superuser role |
| [0015](adr/0015-shared-domain-rules-in-srcshareddomain.md) | Shared domain rules in `src/shared/domain` |
| [0016](adr/0016-identity-model-for-multi-mode.md) | Identity model for multi mode - **pending, required before M5** |
| [0017](adr/0017-contributor-database-workflow-testdatabaseurl-docker-optional.md) | Contributor database workflow (`TEST_DATABASE_URL`; Docker optional) |
| [0018](adr/0018-global-lock-order-with-per-column-advisory.md) | Global lock order with per-column advisory locks |
| [0019](adr/0019-maintenance-runner-with-transaction-scoped-advisory-lock.md) | Maintenance runner with transaction-scoped advisory lock instead of a job queue for v0.1 |
| [0020](adr/0020-navigation-adapter-and-static-demo-build.md) | Navigation adapter and static demo build (hash routing) |
| [0021](adr/0021-session-lookup-through-the-auth-librarys.md) | Session lookup through the auth library's API plus one membership query |
| [0022](adr/0022-invite-by-link-team-onboarding-without-email.md) | Invite-by-link team onboarding without email |
| [0023](adr/0023-design-system-in-designmd-ink-primary.md) | Design system in DESIGN.md: ink primary buttons, single accent, category palette stored by name |
| [0024](adr/0024-geist-fonts-self-hosted-and-phosphor-icons.md) | Geist fonts self-hosted and Phosphor icons |
| [0025](adr/0025-single-theme-source-srcthemetokenscss-with-a.md) | Single theme source (`src/theme/tokens.css`) with a runtime `THEME_FILE` override |
| [0026](adr/0026-solid-through-interfaces-and-a-plain-function.md) | SOLID through interfaces and a plain-function composition root; no DI framework |
| [0027](adr/0027-own-shadcn-style-components-on-radix-primitives.md) | Own shadcn-style components on Radix primitives; no shadcn CLI |

---

## 18. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| No community forms ("build and forget" fails) | High | M4 handover work, co-maintainers before announcing, demo and docs, no-database contributor setup. |
| Unclear positioning against existing OSS tools | High | Target user decided (freelancers and small businesses, low or zero cost); positioning statement and user feedback at the Demo gate. |
| Target users can't or won't self-host | High | Non-expert install path (VPS guide, one-click templates, run-on-your-computer guide), small footprint, Demo gate question; Apache 2.0 lets community or partner hosts offer it if needed. |
| Name collision ("OpenTrack" is used by several existing projects) | Medium | Final name settled in M0 after checking GitHub, npm and container registries. |
| Cross-tenant data leak in multi mode | Critical for SaaS operators | Three isolation layers, composite keys, RLS at M5, isolation test gate; multi mode unsupported before M5. |
| Static demo infeasible with Next.js export | Medium | Spike in M1 step 1; fallback is a separate Vite build of the same screens. |
| Dependency churn (Next.js, React, Tailwind, the auth library) | High over time | Automated update PRs, strong CI, module boundaries around replaceable libraries. |
| Library abandonment (auth, ORM) | Medium | Single import point; specified fallbacks. |
| Design too complex for volunteer maintainers | Medium | Complexity budget, ADRs, shared domain rules, deferred RLS. |
| Insecure fresh installs | High | Mandatory setup token, boot-time secret validation, Host validation, secure-by-default compose file. |
| Scope creep toward commercial feature parity | High | Backlog gating in PLAN; no new feature category before the current milestone's exit criteria are met. |
| Performance cliffs on large boards and workspaces | Medium | One-request board, paginated columns, cheap sidebar, 10k-task performance gate. |
| Timeline slips (part-time development) | Medium | Estimates for full-time and part-time; optional work isolated in M1.5. |

---

## 19. Open questions

1. **Project name**: "OpenTrack" is proposed but collides with existing projects (PLAN section 7); settle in M0.
2. **Positioning**: target user decided (freelancers and small businesses, low or zero cost); the positioning statement is validated at the Demo gate.
3. **Backlog order after v0.1**: client sharing and time tracking first (PLAN section 6), confirmed at the Demo gate.
4. **Demo hosting**: for example GitHub Pages under the project organisation.
5. **Identity model for multi mode** (ADR 0016): needed before M5.
6. Assumed unless changed: markdown descriptions; no email in v0.1 (invite links and an admin CLI cover joining and password resets); Postgres 15+; guest role and project-level permissions after v0.1.

---

## 20. Traceability

| Milestone | HLD sections | Detailed design |
|---|---|---|
| M0 Foundation | 4.3, 5, 16 | LLD-backend 10.4; DESIGN.md (written in M0) |
| M1 UI on mock data | 4.2, 6, 10 | LLD-frontend 2-15; DESIGN.md 3-11 |
| Demo gate | 18, 19 | PLAN 4; DESIGN.md 12-13 |
| M2 Backend | 6, 7.2, 8, 9, 11 | LLD-backend 1-9, 11, 14 |
| M2.5 Team | 2.1 (F5, F10, F13, F14), 9 | LLD-backend 4.9-4.10; LLD-frontend 4.5, 4.8, 15 |
| M3 Release v0.1 | 6 (export/import), 12, 13 | LLD-backend 4.8, 10, 12 |
| M4 Announce and handover | 16, 17, 18 | PLAN 4 |
| M5 Multi-tenant | 7, 12.3 (C) | LLD-backend 3.3, 5.2 |

---

## 21. Revision log

### v0.3: second architecture review (R20-R37)

| ID | Change |
|---|---|
| R20 | Static demo: route-agnostic screens, navigation adapter, hash-routed demo build; spike in M1 step 1 with a Vite fallback |
| R21 | New M2.5 "Team and completeness" (invite links, members, roles, comments); required for v0.1 |
| R22 | M1.5 is now purely optional polish; required items (statuses editor, labels manager, full a11y audit) moved to M2.5; core shortcuts moved into M1 |
| R23 | Per-task client queue for text saves (title and description share `text_version`) |
| R24 | Status deletion reassigns soft-deleted tasks too; board index made non-partial so the foreign-key check stays indexed |
| R25 | Every tenant query leads with `workspace_id`; query-plan test |
| R26 | Global lock order including task creation; client guard against non-ordered neighbour keys |
| R27 | Maintenance runner (transaction-scoped advisory lock) plus CLI, replacing the deferred job queue for v0.1 housekeeping |
| R28 | Session lookup via the auth library's API plus one membership query |
| R29 | Explicit boolean parsing for environment variables |
| R30 | Corrected partitioning statement (range on UUIDv7 id for time; not `created_at`) |
| R31 | One-request board endpoint; project counts only on the project index |
| R32 | Version-skew handling for rolling deploys |
| R33 | Host validation in single mode; per-IP authentication rate limit |
| R34 | "Overdue": client date for display, workspace timezone for server-side features |
| R35 | Members may manage labels; permission matrix and endpoint table aligned |
| R36 | Release (M3) separated from public announcement (M4); target user defined in M0; part-time estimates |
| R37 | HLD reduced to decisions only; each design fact lives in one document |
| R38 | Target user decided (freelancers and small businesses); footprint target 1 vCPU / 1 GB; non-expert install path; backlog reordered (client sharing, time tracking) |
| R39 | Owner's dev environment: Docker Desktop |
| R40 | Name "OpenTrack" proposed; collision with existing projects recorded as an open question |
| R41 | UI review against the installed design skills: DESIGN.md added as the single source for appearance and copy |
| R42 | Verified palette (WCAG AA), ink primary buttons, single accent, nine named category colours stored by name instead of hex |
| R43 | Geist fonts self-hosted; Phosphor icons replace Lucide; shadcn components restyled before use |
| R44 | 17 Web Interface Guidelines fixes in LLD-frontend (real links for cards and rows, shortcut opt-out, aria-live, form attributes, overscroll and safe areas, `translate="no"`, ellipsis, confirmations, `content-visibility`) |
| R45 | Phone patterns (list default, one board column at a time, full-screen sheet) and project templates in the empty state |
| R46 | Marketing site and brand deliverables at the Demo gate; `web-design-guidelines` review in M1 step 7 |
| R47 | All design values in one file (`src/theme/tokens.css`); runtime theme override for Docker operators (`THEME_FILE`); later per-workspace accent |
| R48 | Engineering principles (HLD 4.4): SOLID applied through concrete structures; a single home for every kind of value, enforced by lint and tests |
| R49 | Colour names validated only against `src/shared/palette.ts` (database check constraint removed so the list lives in one place) |
| R50 | Components on Radix primitives without the shadcn CLI; theme applied before paint with an inline script plus `useSyncExternalStore` |

### v0.2: first architecture review (R1-R19)

| ID | Change |
|---|---|
| R1 | Composite `(workspace_id, id)` primary keys; tenant unique constraints include `workspace_id` |
| R2 | Text-field-only optimistic locking |
| R3 | `sort=board` (status order, then position) |
| R4 | Per-column advisory locks in a fixed order |
| R5 | RLS policies written in M2, enabled at M5 |
| R6 | Shared domain rules for services and `LocalRepository` |
| R7 | Contributor database workflow without assuming Docker |
| R8 | M1 scope cut; realistic estimates |
| R9 | Demo gate before M2 |
| R10 | PgBouncer compatibility; connection budget |
| R11 | Fewer round trips per request; statement and idle-transaction timeouts |
| R12 | Setup token always required |
| R13 | Server components call services directly |
| R14 | Hash-based CSP for the static demo |
| R15 | Activity retention; separate `audit_log` |
| R16 | Import ships with export in M3 |
| R17 | Identity model decision before M5 |
| R18 | Domain and TLS design for multi mode; fresh status and membership reads |
| R19 | API unstable until 1.0; backup before upgrade; destructive-migration lint; workspace timezone; per-tenant limits; complexity budget |
