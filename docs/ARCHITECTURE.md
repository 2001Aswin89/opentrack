# Architecture map

A contributor's map of the code: where things are and which way the pieces depend on each other.
The decisions and their reasons are in the [HLD](HLD.md) and the
[decision records](adr/README.md); the details are in [LLD-backend](LLD-backend.md),
[LLD-frontend](LLD-frontend.md) and [DESIGN.md](DESIGN.md).

## The shape

One Next.js application and one Postgres database ([ADR 0002](adr/0002-modular-monolith-on-nextjs-postgres-as.md)).
The same screens run in two places:

- **The demo**: a static build where the data stays in the browser (`npm run build:demo`).
- **The server**: the app at `/app`, with the data in Postgres behind `/api/v1` (`npm run build`).

The screens never know which one they are in. They talk to repository interfaces, and each place
provides its own implementation ([ADR 0006](adr/0006-repository-adapter-seam-for-frontend-first-development.md)).

```
Browser                                       Server
src/features (screens)                        src/app/api/v1 (one catch-all route)
   │                                             │
src/client (repository interfaces)            src/server/http (routes, errors, limits)
   ├── local  (browser store, demo)              │
   └── http   (calls /api/v1) ──── HTTPS ───▶ src/server/services (rules, history)
                                                 │
          src/shared (schemas, domain rules) ◀───┤   used by both sides
                                                 │
                                              src/server/data (SQL, transactions) ──▶ Postgres
```

## Where things are

| Folder | What it holds |
|---|---|
| `src/app` | Next.js routes: the landing page, the demo entry, the server app's catch-all page and the API route. Thin: they hand over to features and the server. |
| `src/features` | The screens, by area: `projects`, `tasks`, `settings`, `shell` (top bar, sidebar), `landing`. |
| `src/components` | The design system's components (`ui/`), our own code on Radix primitives. |
| `src/client` | Repository interfaces (`repositories.ts`), the browser store (`local/`), the HTTP repository (`http/`) and the query client. |
| `src/lib` | Small utilities: navigation adapter (`nav/`), `t()` (`i18n.ts`), formatting, command palette commands. |
| `src/shared` | Shared by browser and server: zod schemas, error codes, limits, and the business rules in `domain/`. |
| `src/theme` | `tokens.css`, the only home of colours, sizes, shadows and motion. |
| `src/messages` | `en.json`, the only home of interface text. |
| `src/server/config` | Every setting the server reads, with defaults and checks. |
| `src/server/http` | The API: route table, request checks, errors as `application/problem+json`, rate limits, OpenAPI. |
| `src/server/services` | Business behaviour on Postgres: projects, statuses, labels, tasks, comments. |
| `src/server/data` | The connection pool, workspace transactions, queries and the migration runner. |
| `src/server/tenancy` | Who is calling and which workspace (a single-user stand-in until sign-in). |
| `src/server/maintenance` | Housekeeping: purges, retention, re-keying board columns. |
| `src/server/export` | Workspace export and import. |
| `src/server/cli` | The admin command line (`npm run cli`). |
| `src/server/composition.ts` | Wires the server's pieces together ([ADR 0026](adr/0026-solid-through-interfaces-and-a-plain-function.md)). |
| `migrations` | Forward-only SQL migrations; `rls/` holds row-level security policies for later. |
| `docker` | The compose file, Caddy, and the self-hosting guides. |
| `e2e` | Playwright tests of the demo and of the app on the server. |
| `scripts` | Build helpers, guards (design tokens, test plan, migrations, licences) and the release check. |
| `docs` | The design documents, the test plan, decision records and reviews. |

## Rules the layout keeps

- Browser code never imports `src/server`. Only `src/server/data` talks to the database, and every
  query filters by workspace first ([ADR 0012](adr/0012-composite-workspaceid-id-primary-keys-every.md)).
- Business rules live once, in `src/shared/domain`, and both the browser store and the server use
  them ([ADR 0015](adr/0015-shared-domain-rules-in-srcshareddomain.md)).
- Nothing is hardcoded: text, design values, settings and limits each have one home
  ([HLD 4.4](HLD.md#44-engineering-principles-modular-solid-nothing-hardcoded)).

## Where to start

| To change | Start in | And check |
|---|---|---|
| How a screen looks or behaves | `src/features` | Component tests next to it; `e2e` for journeys |
| A rule (ordering, completion, limits) | `src/shared` | The conformance suites run it against both stores |
| An API endpoint | `src/server/http` and `src/server/services` | `npm run test:int`; `npm run openapi` updates the document |
| The database | a new file in `migrations` | `npm run lint:migrations` |
| A setting | `src/server/config` | The settings table in `docker/README.md` (a test compares them) |
| Colours or spacing | `src/theme/tokens.css` | `npm run lint` |
| Interface text | `src/messages/en.json` | `npm run typecheck` |
