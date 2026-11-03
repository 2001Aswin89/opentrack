# Open-Source Project Manager — Build Plan

## 1. Goals and constraints (from the owner)

- Open source under **Apache 2.0**. Anyone can self-host, modify, fork, and run it on their own domain with full data ownership.
- The owner does **not** host anything. Build it, release it, hand it to the community. Hosting cost is zero for the owner.
- **Scalable** and **SaaS-capable**: a third party can run one instance for many customer organisations.
- **Start small, see results early**: built **frontend-first**, so something is visible within days. The first milestones are single-user; v0.1 adds the small-team features a company needs (invite links, roles, comments).
- **Who it is for (decided)**: **individual freelancers and small businesses** who want these features at low or zero cost compared with existing tools. Consequences for the design:
  - **Installing must be easy for non-experts**: one-command Docker Compose, a step-by-step guide for a cheap VPS, and one-click templates for popular low-cost hosting platforms. It must also run on the user's own computer for zero-cost single-user use.
  - **Small footprint**: app + Postgres must run comfortably on a 1 vCPU / 1 GB RAM server, the cheapest tier most hosts sell.
  - **Freelancer needs move up the backlog**: read-only client sharing and time tracking (section 6).
- **Working name**: "OpenTrack" (proposed). The name is already used by several unrelated open-source projects, including a well-known head-tracking program that owns the `opentrack` GitHub organisation, so the final name is still open (section 7).
- Features from the competitor reference list (ClickUp, Jira, Asana, MS Project, Teamwork) are added later as a backlog, not up front.

**Design documents:** [docs/HLD.md](docs/HLD.md) records decisions only; [docs/LLD-backend.md](docs/LLD-backend.md) and [docs/LLD-frontend.md](docs/LLD-frontend.md) hold the details; [docs/DESIGN.md](docs/DESIGN.md) owns appearance and copy style. Each fact lives in one document and the others link to it. Precedence: this plan governs scope and sequencing; the LLDs govern design details. Review fixes R1-R37 are listed in the HLD revision log (HLD section 21).

## 2. Key decisions

| Decision | Choice | Why |
|---|---|---|
| License | Apache 2.0 + `NOTICE` | Permissive, patent grant, enterprise-friendly. Contributions accepted under **DCO** (sign-off); no CLA needed since there is no relicensing plan. |
| Stack | TypeScript everywhere: **Next.js (App Router) + React**, Node runtime | Matches the owner's skills; one language and one deployable keeps it maintainable by a community. |
| Database | **PostgreSQL only** | One mandatory dependency. Also covers search (full-text), job queue (pg-boss) and, later, row-level security. No Redis or Elasticsearch in v1. |
| ORM / migrations | Drizzle (SQL-first, migrations checked in, run automatically on boot) | Readable migrations; contributors can reason about the schema. |
| UI | Tailwind v4 + our own shadcn-style components on Radix primitives (`radix-ui`), dnd-kit, TanStack Query, react-hook-form + zod, Phosphor icons, Geist fonts (self-hosted) | No heavy vendor lock; accessible by default. |
| Visual design | **[docs/DESIGN.md](docs/DESIGN.md)**: calm, document-like look; ink primary buttons, one accent colour, nine named category colours; contrast verified | Suits a tool used all day by freelancers and small businesses. |
| Theming | **Every design value in one file**, `src/theme/tokens.css`; Docker operators override any value with a mounted `THEME_FILE` (no rebuild) | Change one place, reflect everywhere. |
| Engineering principles | **Modular and SOLID** (HLD 4.4): small interfaces, swappable implementations with shared contract tests, explicit dependencies; a single home for every kind of value (design tokens, text, settings, limits, defaults), enforced by lint and tests | Keeps the codebase changeable by volunteers. |
| Shared contract | **zod schemas** define every entity and API payload; OpenAPI generated from them | The UI is built against the contract first (mock data), then switched to the real backend with no UI rewrite. |
| Auth | Better Auth (email + password in MVP; OIDC/SSO later) | Self-host friendly, no external service. Verify it is still the maintained choice at M2. |
| Deploy | Single Docker image (Next.js `standalone` output) + Postgres via `docker-compose.yml` | "One command" install. **Avoid Vercel-specific features** so it runs anywhere. |
| Repo layout | Single app first (`src/app`, `src/server`, `src/lib`) with strict server/client boundaries; split into packages only when needed | Less tooling for newcomers. |
| Contributor workflow | UI work needs **no database** (`npm run dev:demo`). Backend work and integration tests use any Postgres 15+ via `DATABASE_URL` / `TEST_DATABASE_URL`; Docker is optional for contributors, Testcontainers only when Docker is present | Contributors shouldn't need Docker for UI work. |
| Owner's dev environment | **Docker Desktop (decided)**, with WSL 2 on Windows | Same Postgres and container setup that operators run; needed for M3 anyway. |

### Tenancy: build multi-tenant-ready from day one, ship single-tenant first

- Every business table carries `workspace_id` (the tenant) and uses a **composite primary key `(workspace_id, id)`** (IDs are UUIDv7), so tables can later be partitioned or distributed by tenant without a rewrite.
- Config flag `DEPLOYMENT_MODE=single | multi`:
  - `single` (default): first run auto-creates one workspace; no sign-up beyond the first admin.
  - `multi`: workspace creation/sign-up, workspace resolved from the subdomain or custom domain by the server-side route wrapper.
- All data access goes through a server layer that requires a workspace context (set on every database transaction from M2). Postgres **row-level security** policies are authored in M2 but **enabled at M5**, together with the non-superuser database role requirement and tenant-isolation tests; multi mode is not supported before then.
- Retrofitting tenancy later is the expensive mistake, so the column and the access layer exist from M2 even though the UI shows a single workspace.

### Licensing decision (settled)

Apache 2.0, final. The owner does not self-host and does not require permission: anyone, including SaaS operators, may run, modify, and redistribute it freely. Multi mode exists so such operators have first-class support.

## 3. Scope

**M1-M2 (single user):** one user, one workspace (auto-created); projects; tasks with title, description, status, priority, due date, labels, subtasks; List and Board views with drag-and-drop; task drawer; quick-add; search and filters; core keyboard shortcuts (`c`, `/`, `Enter`, `Esc`); activity history; light/dark theme; responsive layout.

**Added for v0.1 (M2.5, small teams):** invite members with a copyable single-use link (no email needed), members list, roles (owner, admin, member), comments on tasks, editable statuses, labels manager, real assignees.

**Out of v0.1** (see backlog, section 6): @mentions and notifications, guest role, calendar/timeline/Gantt, time tracking, automations, integrations, AI, attachments, SSO, email, mobile apps.

### Data model (v0.1)

`workspace`, `user` (owned by the auth library), `membership(role)`, `invitation`, `project`, `status`, `task`, `label`, `task_label`, `comment`, `activity`, plus `audit_log` and `instance_setting`. Ordering uses fractional indexing so a drag writes one row; statuses are a per-project ordered list so workflows are configurable.

## 4. Milestones (frontend first)

Estimates assume **one developer working full-time: about 11-15 weeks to v0.1**. Built alongside a job, plan on roughly double (**22-30 weeks**). Each milestone ends with something you can open in the browser or run.

**M0: Foundation (2-3 days)**
- Settle the **project name** (target user already decided, section 1). Check it against GitHub organisations, npm, Docker Hub/GHCR and existing projects in the same space.
- Review [docs/DESIGN.md](docs/DESIGN.md) (drafted) and change anything that doesn't fit, especially the accent colour.
- Create the repo: Next.js + strict TypeScript, Tailwind, shadcn/ui, ESLint, Prettier, Vitest, Playwright, GitHub Actions CI (lint, typecheck, test, build).
- Add `LICENSE` (Apache 2.0), `NOTICE`, `README`, `CONTRIBUTING` (DCO), `CODE_OF_CONDUCT`, `SECURITY.md`.
- Install Docker Desktop (decided; enable WSL 2 and hardware virtualisation on Windows). Add a `docker compose` service for local Postgres and `DATABASE_URL` / `TEST_DATABASE_URL` to `.env.example`.
- Exit: `npm run dev` shows a placeholder page styled only through `src/theme/tokens.css`; lint, typecheck, unit tests and build pass locally and in CI.
- **Status (2026-10-14): done locally.** Next.js 16.4 + strict TypeScript, Tailwind v4 wired to `src/theme/tokens.css` (default palette removed), Geist fonts, typed `t()` with `src/messages/en.json`, palette and contrast tests, design-token guard in `npm run lint`, CI workflow, licence and community files. Moved: Playwright to M1 step 1 (with the first end-to-end test), shadcn/ui setup to M1 step 1 (restyled on arrival), the DCO check to when the GitHub repository exists. Docker Desktop installed (2026-10-30): `docker-compose.yml` runs a local Postgres 17 (`npm run db:up`, `npm run db:down`), checked with both URLs in `.env.example` (a test database can be created and dropped; `pg_trgm` and `citext` load; about 36 MB of memory). The repository is on GitHub.

**M1: Visible UI on mock data (3-4 weeks)**
- **Step 1 is a demo-build spike**: prove that a static export with client-side (hash) routing survives a page refresh on a project created in the browser. Fallback: a small Vite build of the same screens. Everything else builds on this.
- **Status (2026-10-14): spike passed, no fallback needed** (details in LLD-frontend 2.1). Built so far: navigation adapter with hash routing, the demo build and a static test server, project creation and the project page (views are placeholders), shared domain and schema code with UUIDv7 ids, the in-browser data store with cross-tab sync, Button / Input / TextField, the component gallery (`#/dev/ui`), and Playwright end-to-end tests.
- **Step 1 done (2026-10-14).** Added: System / Light / Dark theme (applied before the first paint, synced across tabs), Dialog, ConfirmDialog, Sheet (drawer), Toast, Skeleton and EmptyState, all in the gallery; WCAG 2.1 AA axe checks on the projects page and the gallery in both themes. Next: step 2 (contract, shared domain and local data for tasks).
- **Step 2 done (2026-10-14).** Added: task, status, label and activity schemas; shared rules for ordering keys, task keys, subtask depth, completion dates and text versions; the repository contract for projects, tasks and labels; the in-browser store (schema version 2, upgrades version-1 data and saves it at once) with filters, sorting, paging and the board query; sample projects on a first visit (Malabar Bakes website, Asha Textiles logo, Quarterly GST filing); a read-only list and board preview on the project page; axe checks on both views. Next: step 3 (app shell and project management).
- **Step 3 done (2026-10-18).** Added: the app shell (sidebar that can be hidden on desktop and remembers it, a slide-in menu below 1024 px, top bar with breadcrumbs, a user menu with the theme choice, a skip link); the project index with task counts, Active / Archived and an empty state with both actions; "New project" (name, key, colour, description) and "Start from a template" ("Client project" adds a "Waiting on client" status; "Personal to-dos"); project settings (edit name, colour and description; the key is fixed; archive and restore, archived projects are read-only); workspace settings with the theme and "Reset demo data"; tooltip, menu, colour picker and text area components. Next: step 4 (list view and task drawer).
- **Step 4 done (2026-10-19).** Added: the list view (tasks grouped by status in collapsible groups, sortable by priority, due date and last update, columns that appear as the list gets wider, inline edits of status, priority, assignee and due date that show at once and roll back on failure, 50 rows at a time with more loaded as you scroll); the task drawer (opened by a link with `?task=KEY`, beside the list from 1280 px and over it below, full screen on phones; title and description with autosave, a save queue and conflict handling; labels picked or created inline; subtasks; history; delete with confirmation; read-only in archived projects); component tests with Testing Library. All 30 scenarios of the step are covered (docs/TEST-PLAN.md). Next: step 5 (quick-add, filters, search and shortcuts).
- **Step 5 done (2026-10-20).** Added: title-only quick add at the top of each status group (Enter keeps it ready for the next task; no duplicates on a fast second Enter), New task in the top bar and `c` (only inside a project), a quick-add bar at the bottom on phones; search (title and description) and filters for status, priority, label and due date, all in the URL without filling the history, with group counts that follow them and a "No tasks match" state; `/` to search; single-key shortcuts that never act while typing and can be turned off in settings. All 21 scenarios of the step are covered. Next: step 6 (board view with drag-and-drop).
- **Step 6 done (2026-10-20).** Added: the board (a column per status with counts, first 30 cards and Show more; quick add per column; the filter bar applies to every column); drag-and-drop with a mouse, a long press on touch screens and the keyboard (Space to pick up, arrows to move, Escape to cancel), announced to screen readers; a Move menu as the non-drag way (another status, Move up, Move down); moves show at once, run through a per-card queue and roll back with Retry if saving fails; with filters on, cards move between statuses but not within one; one column at a time with a switcher on phones; reduced motion turns the animations off; `s` opens the status menu in the drawer; a project opens on the board on wider screens and on the list on phones; amber due dates within two days. All 25 scenarios of the step are covered. Next: step 7 (essentials pass).
- **Step 7 done (2026-10-21), one owner check open.** Added: a recovery screen when a page crashes and one error row with Try again for every failed load; a content security policy for the demo (hashes of its inline scripts, no `eval`); `?seed=large` (5,000 tasks in memory, never saved); singular and plural counts; focus kept clear of the top bar and the phone quick-add bar; Firefox and WebKit runs of the golden path. The essentials tests found and fixed: error text below 4.5:1 on the sidebar, a date field without a focus ring, dialogs opening on the close button, Enter ignored just after a keyboard drop, search typed just before switching view being lost (and a race with Next.js's history handling behind it), and zod's `eval` probe. Review notes: docs/reviews/2026-10-20-web-interface-guidelines.md. 16 scenarios, 15 covered; open: a look at every screen on a real phone in light and dark (S7-10, owner). Next: step 8 (demo gate).
- **Step 8 built (2026-10-21); the gate itself is the owner's.** Added: the logo mark and favicon set made from the design tokens; a one-page landing page (hero, real screenshots in light and dark, who it is for, what works today, cost and data) with the demo moved under `demo/` and a link back; share previews; a site 404 page; build settings for a GitHub Pages project site, with every end-to-end test now running under such a path; a hand-started workflow that publishes to GitHub Pages; docs/PUBLISHING.md and a feedback log (docs/demo-feedback.md). Positioning statement, as tested on the landing page: *"Project tracking you can host yourself. Free and open source, for freelancers and small businesses. Your projects stay on your own computer or server."* 12 scenarios, 11 covered. Open, for the owner: settle the name and make the repository public (or keep it private on a paid plan), look at it on a real phone (S7-10), publish, run 5 to 10 tester sessions and decide go, adjust or stop (S8-04).
- zod schemas and **shared domain rules** (`src/shared/domain`: ordering, subtask depth, completion, text-edit versioning), repository interfaces, navigation adapter, `LocalRepository` with seed data.
- App shell, project list and create (blank or **from a template**: "Client project", "Personal to-dos"), **List view** (grouped by status, sorting, inline edits), task drawer (autosave, labels picked or created inline, subtasks, activity), title-only quick-add, basic filters and search, core shortcuts, **Board view** with drag-and-drop (pointer, touch, keyboard, and a "Move to…" menu), light/dark theme, responsive layout, accessibility essentials.
- Not in M1: statuses editor and labels manager (M2.5); command palette, alternate groupings, column visibility, virtualisation, quick-add tokens, i18n lint (M1.5, optional).
- Exit: a fully clickable product with no backend, published as a static demo.

**Demo gate (about 1 week, end of M1)**
- Publish the static demo (free static hosting, no server, no data collection) with a **logo, favicon and one-page landing page** (DESIGN.md sections 12-13), finalise the one-sentence positioning statement, and show it to 5-10 freelancers and small-business owners.
- Draft positioning to test: *"Free, self-hosted project tracking for freelancers and small businesses: runs on a $5 server or your own computer, and your data never leaves it."*
- Questions to ask testers: Would you self-host this, or do you need someone to host it for you? Do you need to share progress with clients? Do you need time tracking or invoicing? What do you use today, and what does it cost you?
- Record feedback and make an explicit **go / adjust / stop** decision before investing in M2.

**M1.5: Optional polish (any time after the Demo gate)**
- Command palette, alternate groupings, column visibility, virtualisation if measurements need it, quick-add tokens, i18n lint warning, a `?` shortcuts sheet, list rows as one Tab stop with arrow keys and `j`/`k` between rows, and a "leave anyway?" prompt for unsaved edits in project settings (the last two from the step 7 review, docs/reviews). None of it blocks v0.1.
- **Step 1 done (2026-10-22): keyboard polish.** Added: the `?` keyboard shortcuts list (also in the account menu and Settings, and it says when single-key shortcuts are off); Down and Up, or `j` and `k`, to move between tasks in the list and on the board, with Left and Right between board columns; "Leave without saving?" when leaving project settings with unsaved edits, and the browser's question when closing the tab. Started before the testers' feedback because it improves what they will see. All 7 scenarios covered. Next in M1.5: the command palette.
- **Step 2 done (2026-10-22): command palette.** Ctrl+K or Cmd+K, or the top bar's search button: go to any project, view or settings page, run New task, New project, a theme or the shortcuts list, and open a task by its key (or, inside a project, by words). All 6 scenarios covered.
- **Step 3 done (2026-10-22): list grouping and columns.** Group the list by status, priority or not at all (kept in the address), and show or hide list columns per project. Counts by priority come from one request (a new `counts` call in the repository contract, added to LLD-backend for M2). Grouping by assignee waits for members. All 6 scenarios covered.
- **Step 4 done (2026-10-22): quick-add shortcuts.** `!high`, `^tomorrow`, `#design` and `@me` in a new task's title set its priority, due date, labels and assignee, with a preview under the field. All 6 scenarios covered.
- **Step 5 done (2026-10-22): Markdown descriptions** (required for v0.1, frontend only). Write and Preview tabs in the task details; headings, emphasis, lists, task lists, tables, quotes, code and links; HTML shows as text and never runs; links open in a new tab; images show as links. All 4 scenarios covered.
- **Step 6 done (2026-10-22): untranslated text warning.** `npm run lint` warns when interface text is written into a component instead of coming from `t()`; the app had none. Both scenarios covered.
- **Step 7 done (2026-10-22): performance at 5,000 tasks.** With `?seed=large` on a 4x slower CPU: the list shows in 1.7 s, a task opens in 0.43 s, scrolling to 1,000 rows has no task over 200 ms, and the demo loads 310 KB of JavaScript (was 400 KB). Done with the React Compiler, rows that mount their menus and date field when used, list groups as ARIA tables of `div` rows (so off-screen rows skip layout and paint), a smaller first page, `zod/mini`, and screens that load when opened. Virtualisation was measured as not needed. Found and fixed on the way: search text lost on slow devices, and the top bar's New task and search buttons hidden under the React Compiler. Numbers, budgets and decisions: docs/PERFORMANCE.md (`npm run test:perf`). All 4 scenarios covered.
- **Step 8 done (2026-10-22): design audit.** The app checked against the `redesign-existing-projects` checklist in both themes, on desktop and phone (docs/reviews/2026-10-22-design-audit.md). Fixed: list column headers at one height, keys and titles on one line in narrow lists, status and assignee names no longer cut short (Updated shows on wide lists only), row due dates shown like everywhere else, and 120 ms colour transitions on every hover. Recorded with reasons: the checklist's decorative suggestions (DESIGN.md keeps the app calm), and for later a filter sheet on phones. Both scenarios covered.
- **Step 9 done (2026-10-22): follow-ups from steps 7 and 8.** On phones the filter bar is the search field and one Filters button (with the number of filters on) that opens a sheet with the filters and the list's Group by and Columns, so tasks start right under the search. The command palette loads the first time it opens (demo JavaScript 310 KB to 307 KB). All 3 scenarios covered. M1.5 is complete; next is M2, which starts with the auth spike and needs Docker Desktop for Postgres (both open, see M0 and the owner's notes).

**M2: Real backend and persistence (3-4 weeks)**
- Auth spike and ADR **before** the schema is frozen (user-id type, hashing, email normalisation, session lookup).
- **M2 step 2 done (2026-10-30): database foundation.** The initial schema (workspaces, projects, statuses, tasks, labels, task labels, activity, with composite keys and the design's constraints), a migration runner with a lock and checksums (`npm run db:migrate`), the connection pool and the workspace transaction helper, database settings, and integration tests against a real Postgres (`npm run test:int`, also in CI). Users, sign-in and the other tables come with their features. 8 scenarios covered.
- **M2 steps 4 and 6 (part) done (2026-10-30): projects, statuses and labels on Postgres.** Services and queries for all three, with the browser store's exact rules (key suggestion and colours, archive, version checks, unique names, the 20-status limit, reorder, delete with move, category changes that complete tasks, label counts). One conformance suite now runs against both the browser store and Postgres (19 tests each), plus Postgres tests for tasks inside status changes, limits under concurrency and workspace separation. Next: tasks and the board query, then the HTTP routes. 7 scenarios covered.
- **M2 steps 5 and 6 (part) done (2026-10-30): tasks on Postgres.** Create, get, list with filters, sorting and pages, counts, update with text versions, move with ordering, delete and Undo, labels, history, and the board query, all with the browser store's rules. The task tests of the browser store are now one conformance suite that both implementations pass (38 tests each), and a deliberate-breakage check showed the suite catches wrong filters and sorting. Postgres-only tests cover moves and creates at the same time (no deadlocks, gap-free numbers, stale text edits refused), renumbering when positions run out, and workspace separation. 6 scenarios covered. Next: the HTTP routes and, with sign-in, the real assignee check.
- **M2 step 6 done (2026-10-30): the HTTP API and the app's HTTP repository.** `/api/v1` over the services (projects, statuses, labels, tasks, board, counts, history, health), with the error model as `application/problem+json`, request ids, a same-site check on changes, body limits and a catch-all Next.js route; `createHttpRepositories` makes the app's data layer speak to it. A single-user stand-in decides who is calling until sign-in (it replaces only `authenticate`). Both conformance suites now also pass **end to end through the HTTP repository, the API and Postgres** (161 integration tests), and the real server was started and called over HTTP. 9 scenarios covered. Not yet: rate limits and sign-in, export and import, OpenAPI output, switching the app's screens to the HTTP repository (next entry).
- **M2 step 7 done (2026-10-30): the app on the server.** `/app` runs the same screens as the demo on the HTTP repository: it asks `GET /api/v1/me` who is using it (workspace and name; a Try again if the server does not answer), keeps everything in Postgres and has none of the demo's notes or reset control. Browser tests for it run with `npm run test:server` (a fresh database and the built server; opt-in, not part of `npx playwright test`). 4 scenarios covered (S25-01 to S25-04). Not yet: sign-in, routes without the `#`, rate limits, export and import.
- **M2 step 8 done (2026-10-30): rate limits.** In-memory token buckets per person: 600 reads and 120 changes a minute by default (`RATE_LIMIT_READ_PER_MIN`, `RATE_LIMIT_WRITE_PER_MIN`, 0 turns one off), answered as 429 `rate_limited` with `Retry-After`; the health check is exempt; the key map is bounded and forgets idle keys. Sign-in buckets come with sign-in. 3 scenarios covered (S26-01 to S26-03).
- **M2 step 9 done (2026-11-01): maintenance runner and CLI.** Every replica ticks every `MAINTENANCE_INTERVAL_MIN` (15) minutes; a run takes one advisory lock for its transaction, so only one does the work. It purges tasks deleted more than `SOFT_DELETE_RETENTION_DAYS` (30) ago with their subtasks, labels and history, prunes history older than `ACTIVITY_RETENTION_DAYS` (0 keeps it all), and re-keys board columns whose position keys grew long; each task works in batches within a 20 second budget. `npm run cli -- maintenance:run [--task <name>]` does one run for cron (`MAINTENANCE_ENABLED=false`). The `sessions` task comes with sign-in. No index serves the purge and prune filters yet; add one if those tables get large. 8 scenarios covered (S27-01 to S27-08).
- **M2 step 10 done (2026-11-02): OpenAPI document.** `GET /api/v1/openapi.json` (public) serves OpenAPI 3.1 built from the route table, one description per route (`src/server/http/api-docs.ts`) and the zod schemas the services validate with, so limits and strictness come from one place. Task filters appear as query parameters, errors as `application/problem+json`, and the rate limit on every limited route. A committed copy in `docs/api/openapi.json` must match the code (`npm run openapi` updates it). 6 scenarios covered (S28-01 to S28-06). Responses of lists, the board and counts are described by hand, not from a schema.
- **M2 step 11 done (2026-11-03): addresses without #.** On the server every screen is a path under `/app` (`/app/projects/WEB/board?task=WEB-12`), answered by one catch-all page and changed with the History API; `/` opens `/app`, and old `/app#/…` links become paths. The demo keeps `#`, which every static host serves. 3 scenarios covered (S31-01 to S31-03).
- **M2 step 12 done (2026-11-03): query plans.** With one small workspace among 20,000 tasks of others, every read behind the list, board, counts, task and history is explained and none scans the task, activity or task label table in full; migration 0003 adds the indexes for the maintenance runner's purge and prune. Concurrency was covered in steps 4 to 6 (S22-05, S22-06, S23-02, S23-03, S23-05). 2 scenarios covered (S32-01, S32-02). M2 is complete apart from sign-in.
- Postgres schema and migrations (composite primary keys, `workspace_id` everywhere, RLS policies written but not enabled), services reusing `src/shared/domain`, `/api/v1` handlers validated by the zod schemas (including the one-request board endpoint), OpenAPI output.
- Maintenance runner (purges, retention, renormalisation) and the matching CLI commands.
- Real Next.js route tree as thin wrappers around the M1 screens; swap the repository from mock to API; one repository conformance suite against both implementations.
- Email/password auth; first-run setup protected by a setup token generated at first boot.
- Exit: data survives restarts; integration tests pass against a real Postgres (`TEST_DATABASE_URL`); concurrency tests (parallel moves in both directions, concurrent creates, drag while editing) and query-plan checks pass.

**M2.5: Team and completeness (2-3 weeks, required for v0.1)**
- Invite by single-use, expiring link (role chosen by the inviter), accept-invite page, members list with role changes and removal, comments in the task timeline, real assignee picker, statuses editor, labels manager, full accessibility audit.
- Exit: two people on one instance can share a project, assign tasks to each other and discuss them in comments.
- **Built ahead of M2, on the browser store** (frontend first, as in M1; the server implements the same repository methods in M2):
  - **Step 1 done (2026-10-22): labels manager.** Settings lists every label with its colour and how many tasks use it; rename in place, recolour from the swatch, delete after a confirmation that says how many tasks lose it (history keeps the name), and add new labels. All 7 scenarios covered.
  - **Step 2 done (2026-10-22): statuses editor.** Project settings list the statuses in board order: rename in place, change category (tasks become done or not done to match), reorder by dragging, with the keyboard or with Move up and Move down, add up to 20, and delete after choosing where the tasks go (each moved task's history says why; the last status stays). Archived projects show them read-only. All 8 scenarios covered. Left for M2.5 proper: members, invites, comments and the real assignee picker (these need users and sign-in), and the full accessibility audit.
- **QA round 1 done (2026-10-23): fixes from the tester's audit** (answered in docs/reviews/2026-10-22-qa-ux-audit.md). Fixed: a lost click right after closing a dialog or menu, the board's scrollbar floating under the cards, columns not using the width, empty-column text, dialogs jumping on errors, Undo after deleting a task, Shift+Enter to create and open, tab titles, filter labels naming their choice, the drawer's date format, the key hint, card titles on hover, a fuller card menu (Open, Copy link, Delete), clearer Low and Medium priority icons, and an unsaved-changes hint in project settings. Answered with reasons: design-system and feature requests (time tracking, users, dashboards stay with their milestones). All 15 scenarios covered. Before it: Next.js 16.4.2 for a critical security advisory.

**M3: Self-hosting release, v0.1 (about 1 week)**
- Dockerfile (multi-stage, non-root), `docker-compose.yml` (app + Postgres + volume), `.env.example`, migrations on boot (direct connection), `/healthz` and `/readyz`.
- **Export and import** of the versioned JSON format, so data can always move between instances.
- Docs: install, reverse proxy and TLS with a custom domain (Caddy/Traefik/nginx), backup/restore, **backup-before-upgrade**, configuration reference, connection budget, rolling-deploy notes.
- **Non-expert install path**: a step-by-step guide for a cheap 1 GB VPS, a "run it on your own computer" guide, and one-click templates for at least one or two popular low-cost hosting platforms.
- Footprint check: the compose stack runs on 1 vCPU / 1 GB RAM with a seeded workspace.
- CI: destructive-migration lint; release workflow publishing the image to GHCR on tag.
- Exit: v0.1 is **tagged and published (not yet announced)**. A stranger can run `docker compose up` and have a working instance on their own domain, and can move data between two instances.
- **Step 1 done (2026-11-03): export and import.** A workspace is written as one versioned JSON document (`schemaVersion` 1) from a read-only snapshot, in batches and streamed: `GET /api/v1/export` (once a minute per workspace, `RATE_LIMIT_EXPORT_PER_MIN`), Download export in settings on the server, and `npm run cli -- workspace:export --file <path>`. `workspace:import --file <path>` loads one into an empty workspace in one transaction, all or nothing, keeping ids and numbers and checking the row counts; older versions go through upgrade functions, newer ones are refused. The import reads the whole file into memory; members come with M2.5. 10 scenarios covered (S29-01 to S29-10).
- **Step 2 done (2026-11-03): container image and compose.** A multi-stage `Dockerfile` (Next.js standalone with `OPENTRACK_STANDALONE=1`, non-root user 10001, read-only root file system, health check on `/api/v1/healthz`); `scripts/start.mts` applies migrations at start (`MIGRATE_ON_BOOT=false` turns it off) and stops with one plain message on a bad setting. `docker/docker-compose.yml` runs it with Postgres sized for 1 GB, and with `--profile https` Caddy for automatic HTTPS on `DOMAIN`. `docker/README.md` covers install, HTTPS, backups and restore, export and import, upgrades and every setting. CI builds the image and starts it against Postgres; a `v*` tag publishes it to GHCR for amd64 and arm64. Docker was not available on the build machine, so the image itself was first built in CI. 3 scenarios covered (S30-01 to S30-03).
- **Step 3 done (2026-11-03): migration lint.** `npm run lint:migrations` (in `npm run check` and CI) fails on statements that drop, rename, retype, make a column required, truncate, delete or bulk-update unless the file carries `-- destructive: reviewed (why)`, and checks the files are numbered in order. 3 scenarios covered (S33-01 to S33-03).

**M4: Community handover and public announcement (about 1 week)**
- Dependabot/Renovate with auto-merge for passing patch updates, issue and PR templates, "good first issue" labels, architecture overview and ADRs in `docs/`, `MAINTAINERS.md` and `GOVERNANCE.md`.
- Move the repo to a GitHub **organization**, add 1-2 co-maintainers, publish the trademark/name policy (Apache 2.0 grants no trademark rights).
- Expand the landing page into the project website (install guides, screenshots, FAQ) for the announcement.
- **Announce v0.1 publicly only once at least two maintainers exist.**
- Exit: the project can survive without you actively maintaining it.

**M5 (later, 3-4 weeks): Multi-tenant mode**
- Decide the identity model (global vs per-workspace users) in an ADR first.
- Sign-up and workspace creation, host-based workspace resolution, custom-domain mapping and the TLS guide (wildcard and on-demand certificates), **enable RLS** with a non-superuser app role, per-workspace limits and rate-limit keys, tenant-isolation test matrix as a release gate, operator guide for SaaS hosts.

## 5. Scalability and "forget it" design rules

- **Stateless app, state only in Postgres** (plus an object-storage abstraction for files later), so it scales by adding replicas behind a load balancer.
- Cursor pagination everywhere; indexes led by `workspace_id`; connection pooling guidance (PgBouncer) in the docs.
- Housekeeping (purges, retention, renormalisation) via a built-in maintenance runner guarded by a Postgres advisory lock, also available as CLI commands for cron. pg-boss only when a real queue is needed (webhooks, email). Redis, Elasticsearch, or WebSockets only behind optional adapters, never hard requirements.
- Hot paths stay cheap: the board loads in one request; project task counts are computed only on the project index page.
- Boring, pinned dependencies; committed lockfile; automated dependency PRs; strong CI so community PRs can be merged safely.
- Everything configurable via environment variables. No telemetry, no phone-home, no external service required to run.
- Public surfaces that forks can rely on: versioned `/api/v1` (documented as **unstable until 1.0**), a documented migration policy, semantic versioning with a changelog.
- Database hygiene: composite `(workspace_id, id)` primary keys; `statement_timeout` and idle-in-transaction timeouts; a documented connection budget (replicas x pool size below `max_connections`); PgBouncer only with direct connections for migrations; no `LISTEN/NOTIFY` through a pooler.
- Complexity budget: every new infrastructure dependency or cross-cutting mechanism needs an ADR; prefer dropping a feature to adding a service.

## 6. Post-MVP backlog (from the competitor feature list)

Rough order, to be re-prioritised by the community:
1. **Client sharing** (freelancer priority): read-only guest access or share links so a client can see a project's progress, plus the guest role and project-level permissions it needs.
2. **Time tracking** (freelancer priority): timers and manual entries, billable vs non-billable, per-client and per-project totals, CSV export; invoicing later.
3. Collaboration: @mentions, in-app notifications.
4. Views and planning: calendar, table view, milestones, saved filters.
5. Custom fields, templates, recurring tasks, attachments (S3-compatible or local disk).
6. API tokens, webhooks, import from Trello/Asana/Jira/CSV.
7. Automation rules, dashboards and reports.
8. SSO (OIDC/SAML), i18n catalogues.
9. Timeline/Gantt with dependencies and critical path (a distinct, hard subsystem, so late).
10. Plugin/extension API, optional AI (bring-your-own key or local model), real-time collaboration.

The order of items 1 and 2 reflects the target user and is confirmed or changed at the Demo gate.

## 7. Risks and open questions

- **"Build and forget" vs. real maintenance**: community takeover only happens if contributors show up. M4 and early co-maintainers are the mitigation; budget some promotion time (README demo GIF, a launch post).
- **Differentiator (largest product risk)**: existing OSS tools (OpenProject, Plane, Taiga, Redmine, Leantime) overlap. The positioning statement is produced at the **Demo gate** (end of M1) and validated with 5-10 target users before M2 starts; no amount of design work reduces this risk.
- **Name and trademark**: "OpenTrack" collides with several existing open-source projects, including a popular head-tracking program that owns the `opentrack` GitHub organisation (about 5,000 stars) and a Next.js/Postgres analytics tool. That means search confusion and no matching GitHub organisation or package names. Either pick a distinct name in M0 or use a qualified form (for example "OpenTrack PM") after checking availability. Publish the trademark policy in M4. Candidates screened on 2026-10-22, with Plotstead suggested first: [docs/naming-candidates.md](docs/naming-candidates.md).
- **Target users may not be technical enough to self-host**: mitigated by the non-expert install path (M3), the small footprint, and the Demo gate question "would you self-host this?". If most testers say no, the plan needs community or partner hosting options (anyone may host it under Apache 2.0) rather than the owner hosting.
- **Design skills need an image tool**: `brandkit`, `imagegen-frontend-web` and `image-to-code` generate images; without an image-generation tool they serve as checklists only, and the logo is drawn by hand (DESIGN.md section 13).
- **Static demo feasibility**: Next.js static export cannot serve routes created in the browser; the M1 step-1 spike (hash routing, Vite fallback) retires this risk before screens are built.
- **Scope creep**: the competitor list is a backlog; don't start backlog item 2 until M3 ships.
- **Library choices** (Better Auth, Drizzle): re-check maintenance status at M2; both sit behind module boundaries so they can be replaced.
- **Dependency churn vs. "build and forget"**: Next.js, React, Tailwind, Drizzle and the auth library change quickly. Mitigation: automated dependency PRs, CI strong enough to merge them with confidence, and co-maintainers. Without active maintainers the project will rot, so recruiting them is part of the plan (M4), not optional.
- **Timeline**: 11-15 weeks full-time, 22-30 weeks part-time. Scope is cut (M1.5 first) before dates slip.

## 8. Verification

Per-step scenarios and the definition of done: [docs/TEST-PLAN.md](docs/TEST-PLAN.md).


- M1: exercise create/edit/drag/filter in a browser; Playwright e2e for the golden path; in the static demo build, create a project, open its board, refresh, and use a deep link. Publish the demo and collect feedback (Demo gate).
- M2.5: two browsers with two users: invite, accept, assign, comment, change a role, remove a member.
- M2: integration tests against real Postgres; restart the server and confirm data persists.
- M3: on a clean machine, `docker compose up`, open on a custom domain, back up and restore, upgrade to a newer image, and import an export into a fresh instance.
- M5: tenant-isolation tests proving workspace A can never read or write workspace B's data.
