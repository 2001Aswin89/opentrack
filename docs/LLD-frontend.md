# Low-Level Design: Frontend

Companion to [HLD.md](HLD.md) section 10 and [LLD-backend.md](LLD-backend.md). Status: **Draft v0.4** (review fixes R1-R46 applied; see HLD section 21). This document is the single source for frontend **behaviour**; all appearance (colours, type, spacing, icons, motion, component looks, copy style) lives in [DESIGN.md](DESIGN.md). Items marked **M1.5** are optional polish; items marked **M2.5** are required for v0.1.
Scope: everything built in **M1** (UI on mock data) and wired to the API in **M2**.

---

## 1. Principles

1. **Contract first**: all data shapes come from `src/shared` zod schemas. The UI never invents fields.
2. **Adapter seam**: the UI talks only to repository interfaces; `LocalRepository` (M1) and `HttpRepository` (M2) are interchangeable and pass one shared conformance suite.
3. **URL is state**: view, filters, sort, and the open task live in the URL, so every screen is refresh-safe and shareable.
4. **Four states, always**: loading, empty, error, populated, for every data view.
5. **Optimistic by default for fast, reversible edits** (move, edit, label); pessimistic for destructive or structural actions (delete, status delete).
6. **Keyboard and screen-reader parity** with pointer interactions.
7. **No server imports** in client code (lint-enforced).
8. **Navigation adapter**: feature screens never import `next/navigation` or `next/link` directly; they use `lib/nav`, which has a Next.js implementation (real app) and a hash-router implementation (static demo) (R20).

---

## 2. Project structure

```
src/
├── app/
│   ├── (auth)/login/page.tsx, setup/page.tsx
│   ├── (app)/layout.tsx                  server: session check, providers, shell
│   ├── (app)/page.tsx                    redirect to last project or /projects
│   ├── (app)/projects/page.tsx           project index
│   ├── (app)/projects/[key]/layout.tsx   project header, view tabs
│   ├── (app)/projects/[key]/list/page.tsx
│   ├── (app)/projects/[key]/board/page.tsx
│   ├── (app)/projects/[key]/settings/page.tsx
│   ├── (app)/settings/page.tsx           workspace, profile, export
│   ├── (app)/settings/members/page.tsx   members and invites (M2.5)
│   ├── (auth)/invite/[token]/page.tsx    accept an invite (M2.5)
│   ├── page.demo.tsx, layout.demo.tsx    static demo entry (section 2.1)
│   ├── api/v1/...                        route handlers (backend LLD)
│   ├── layout.tsx, globals.css, error.tsx, not-found.tsx
├── components/
│   ├── ui/                               design-system primitives (shadcn-style)
│   └── shell/                            Sidebar, Topbar, CommandPalette, ThemeToggle, UserMenu
├── features/
│   ├── projects/   ProjectList, ProjectCard, ProjectForm, useProjects, project.keys
│   ├── tasks/      TaskDrawer, TaskForm, TaskRow, TaskCard, QuickAdd, PriorityBadge,
│   │               DueDateChip, AssigneeSelect, SubtaskList, ActivityFeed, useTask*, task.keys
│   ├── board/      Board, BoardColumn, DragLayer, useBoardData, dnd.ts
│   ├── list/       TaskTable, ListGroup, ColumnMenu, useListData
│   ├── filters/    FilterBar, FilterChips, useFilters (URL state)
│   ├── labels/     LabelPicker, LabelManager
│   ├── settings/   StatusEditor, ExportButton
│   ├── members/    MemberList, InviteDialog, AcceptInvite (M2.5)
│   └── comments/   Timeline, CommentComposer, CommentItem (M2.5)
├── client/
│   ├── repositories.ts                   interfaces
│   ├── local/                            LocalRepository + seed + storage + latency sim
│   ├── http/                             HttpRepository + fetcher + problem+json parsing
│   ├── provider.tsx                      <RepositoryProvider>, useRepositories()
│   ├── query-client.ts                   QueryClient defaults
│   └── errors.ts                         ApiError, isConflict(), toUserMessage()
├── theme/                                tokens.css: the single source of every design value (DESIGN.md section 0)
├── lib/                                  utils: cn(), dates, keyboard, i18n, url-state, ids; nav/ (navigation adapter)
└── shared/                               zod schemas, DTO types, activity union, error codes; domain/ (shared business rules)
```

Rules: `features/*` may import `components/ui`, `client`, `lib`, `shared`; `components/ui` imports only `lib` and `shared` types; features do not import each other except through their public `index.ts` (enforced with ESLint boundaries).

### 2.1 Demo build and routing (R20)

Next.js static export (`output: "export"`) cannot run server code that reads cookies, route handlers or middleware, and it only emits dynamic routes that `generateStaticParams` lists at build time. Projects created in the demo exist only in the visitor's browser, so a path like `/projects/WEB/board` cannot be pre-rendered and would 404 on refresh. Design:

- **Screens are route-agnostic** (`ProjectsIndexScreen`, `ProjectListScreen`, `ProjectBoardScreen`, `SettingsScreen`...). They read parameters and search state only through `lib/nav`.
- **`lib/nav`** exposes `useRoute()` (screen + params), `useSearchState()` and `navigate()`, with two implementations:
  - **Next.js** (`next/navigation`), used by the real app's route tree from M2. Each `page.tsx` is a thin wrapper that renders one screen.
  - **Hash router** (`/#/projects/WEB/board?status=...`), used by the demo. The server only ever serves `index.html`, so refresh and deep links work on any static host, with no rewrite rules.
- **Two route trees, one codebase**: the demo's only entry is `app/page.demo.tsx` with `app/layout.demo.tsx`. With `DEMO=1`, `next.config` sets `pageExtensions: ["demo.tsx"]` and `output: "export"`, so the real tree (`page.tsx`, `route.ts`, middleware) is invisible to the demo build; otherwise `pageExtensions` is the default and `*.demo.tsx` files are ignored.
- **M1 is developed entirely through the demo tree** (`npm run dev:demo`). M2 adds the real route tree as thin wrappers around the same screens.
- **Spike in M1 step 1**: verify the `pageExtensions` switch and hash routing with the installed Next.js version (build, deploy to a static host, create a project, refresh, deep link). **Fallback**: a small Vite app for the demo that imports the same screens, `lib/nav` hash implementation and `LocalRepository`.
- **Spike result (2026-10-14, Next.js 16.4): passed; no fallback needed.**
  - `OPENTRACK_DEMO=1` switches `next.config.ts` to `output: "export"`, `pageExtensions: ["demo.tsx"]` and `distDir: "dist-demo"` (so the demo build never touches the server build's `.next`). Each build sees only its own route tree, confirmed by the page titles of both builds.
  - The demo build must turn off `cacheComponents` and `partialPrefetching`: Next.js refuses partial prerendering in export mode ("PPR cannot be enabled in export mode"). The demo is a client-side app, so nothing is lost; the server app keeps both.
  - Proven by `e2e/demo-routing.spec.ts` against the build served like a plain static host (`scripts/serve-static.mjs`: files only, no rewrites, real 404s): a project created in the browser survives refresh, deep links work in a new tab, Cmd/Ctrl+click on a project link opens it in a new tab, unknown projects and pages show helpful messages.
- The demo has no server, so there is no session: `SessionProvider` holds a fixed local demo user, and settings show "Reset demo data" instead of export.
- **Built in M1 step 8 (the demo site)**: the static site has the landing page at its root (`app/page.demo.tsx`) and the demo under `demo/` (`app/demo/page.demo.tsx`), with a site-styled `404.html` (`app/not-found.demo.tsx`). The demo build uses `trailingSlash: true`, so every page is a folder with an `index.html` that any static host serves. Its settings (base path for a GitHub Pages project site, public address for share previews, output folder, source link) are read and validated once in `src/server/config/site.ts`. The end-to-end tests build under `/opentrack/` into `dist-e2e`, so every test also checks the base path; `scripts/serve-static.mjs` serves under a path, redirects folders to a trailing slash and returns the site's 404 page, as GitHub Pages does. The demo links back to the landing page with `../`, which is right under any base path. Replace navigations use `location.replace` (M1 step 7).

---

## 3. Data access layer

### 3.1 Repository interfaces

```ts
interface Page<T> { data: T[]; nextCursor: string | null }

interface ProjectRepository {
  list(p?: { archived?: boolean; includeCounts?: boolean; cursor?: string }): Promise<Page<Project>>;
  get(idOrKey: string): Promise<ProjectWithStatuses>;
  create(i: CreateProjectInput): Promise<Project>;
  update(id: string, i: UpdateProjectInput): Promise<Project>;
  setArchived(id: string, archived: boolean): Promise<Project>;
  board(id: string, f: TaskFilter): Promise<Board>;   // { columns: [{ statusId, count, tasks, nextCursor }] } (R31)
}
interface StatusRepository {
  create(projectId: string, i: CreateStatusInput): Promise<Status>;
  update(id: string, i: UpdateStatusInput): Promise<Status>;
  reorder(projectId: string, i: MoveInput): Promise<Status>;
  remove(id: string, moveTasksTo: string): Promise<void>;
}
interface TaskRepository {
  list(f: TaskFilter, cursor?: string): Promise<Page<Task>>;
  get(id: string): Promise<TaskDetail>;
  getByKey(key: string): Promise<TaskDetail>;
  create(i: CreateTaskInput): Promise<Task>;
  update(id: string, i: UpdateTaskInput): Promise<Task>;     // text edits carry textVersion; may throw ApiError{code:"version_conflict", current}
  move(id: string, i: MoveTaskInput): Promise<Task>;
  remove(id: string): Promise<void>;
  setLabels(id: string, labelIds: string[]): Promise<Task>;
  activity(id: string, cursor?: string): Promise<Page<Activity>>;
}
interface LabelRepository { list(): Promise<Label[]>; create/update/remove... }
interface MemberRepository { list(); updateRole(userId, role); remove(userId) }                       // M2.5
interface InvitationRepository { list(); create(role): Promise<{ link: string }>; revoke(id); status(token); accept(token, input?) }   // M2.5
interface CommentRepository { list(taskId, cursor?); create(taskId, body); update(id, body); remove(id) }   // M2.5
interface SessionRepository { me(): Promise<Me>; signIn(...); signOut(); setupStatus(); setup(...) }
```

All methods return validated DTOs; `HttpRepository` parses responses with the zod schemas in dev/test and trusts them in prod; errors are normalised to `ApiError { status, code, message, fieldErrors?, current? }`.

### 3.2 `LocalRepository` (M1 backend stand-in)

- Storage: in-memory data hydrated from `localStorage` key `opentrack.demo.v1`; schema version stored; mismatch or corrupt data -> start empty (or with seed). Writes are **batched to the end of the current task** (one write per user action, also flushed on `pagehide`). A 500 ms debounce was tried and rejected in the spike: a tab opened right after creating a project read storage before the write and showed "Project not found". `?seed=large` data is kept in memory only and never persisted. If storage is blocked or full, the demo keeps working in memory.
- **Contains storage only; business rules come from `src/shared/domain` (R6)**, the same pure functions the server services call: numbering (`KEY-n`), default statuses, subtask depth <= 1, `completed_at` handling, text-version checks and conflict errors, fractional ordering (`ordering.ts`), soft delete, label uniqueness. A rule is never written twice.
- **Structure (built in M1 step 2)**: `local-commands.ts` holds the logic as synchronous commands that validate everything before their first write, so a rejected command changes nothing; `local-repositories.ts` wraps them in the async interfaces (a thrown `AppError` becomes a rejected promise, like a failed HTTP call); `local-task-query.ts` holds filtering and sorting as pure functions mirroring the server's queries; `local-task-view.ts` derives the task key, labels and subtask counts. Sample data (`sample-data.ts`, user content rather than interface text, so not in the message catalog) is created by `seed.ts` through the same commands on a first visit, and written at once so a second tab or instance finds it instead of adding it again. Data from an older schema version is upgraded on load and also written at once, so ids created by the upgrade stay stable.
- Dev affordances: `?latency=300` simulated delay, `?failRate=0.1` random failures, `?seed=large` generates 5,000 tasks for performance work, Settings > "Reset demo data".
- **Built in M1 step 7**: `?seed=large` builds one project, BULK, with 5,000 tasks spread over the default statuses, directly as data (`large-sample.ts`; creating them one by one through the commands would be slow). It lives in memory only: the store gets no storage, so nothing is saved and the visitor's own demo data is untouched.
- Cross-tab consistency: a `storage` event listener reloads the store from storage and invalidates every query when another tab changes the demo data.
- **Conformance suite** (`client/conformance.test.ts`), introduced in **M2** when the second implementation exists: one table of scenarios run against both `LocalRepository` and `HttpRepository` (against a test server with Postgres). Divergence fails CI. In M1, the shared domain functions have their own unit tests. If drift persists anyway, evaluate PGlite (Postgres in WASM) to run the real service code in the browser.

### 3.3 Query keys and cache policy

```ts
export const qk = {
  me: ["me"],
  projects: (archived = false) => ["projects", { archived }],
  project: (key: string) => ["project", key],
  board: (projectId: string, filter: TaskFilter) => ["tasks", "board", projectId, filter],   // first page + count of every column
  tasks: (filter: TaskFilter) => ["tasks", filter],               // list pages
  column: (projectId: string, statusId: string, filter: TaskFilter) => ["tasks", "column", projectId, statusId, filter],
  task: (id: string) => ["task", id],
  activity: (taskId: string) => ["activity", taskId],
  labels: ["labels"],
  members: ["members"],                                            // M2.5
  invitations: ["invitations"],                                    // M2.5
  comments: (taskId: string) => ["comments", taskId],             // M2.5
} as const;
```

Defaults: `staleTime` 30 s for lists (5 min for the project index with counts, which the sidebar never requests; R31), 0 for the open task; `gcTime` 5 min; retries: 2 with backoff for network/5xx, **0 for 4xx**; `refetchOnWindowFocus` true (cheap keep-fresh until real-time exists); `networkMode: "offlineFirst"` is *not* used (no offline mode in v0.1; a banner shows when `navigator.onLine` is false and mutations are disabled).

---

## 4. Screens and component design

### 4.1 App shell

- **Sidebar** (collapsible, remembers state in `localStorage`): workspace name, "All projects", favourites (post-MVP), project list with colored dot and key, "Settings". On < 768 px it becomes an off-canvas drawer opened by the topbar menu button.
- **Topbar**: breadcrumbs, global search input (opens command palette in search mode), "New task" button, user menu. The theme setting (System / Light / Dark) lives in the user menu and settings, not as a top-bar toggle.
- **Command palette** (`Cmd/Ctrl+K`; **M1.5**): sections: Navigate (projects, views), Actions (new task, new project, theme), Tasks (search by key/title via the same `tasks.list` with `q`). Fully keyboard operable (cmdk-style).
- **Core shortcuts ship in M1**: `c` new task, `/` focus search, `Enter` open, `Esc` close. Single-key shortcuts are ignored while focus is in an input, textarea, select or contenteditable, and can be **turned off in settings** (WCAG 2.1.4). A `?` shortcuts sheet is M1.5.
- Icon-only buttons (sidebar toggle, card menu, column `+`, close) carry an `aria-label` and a tooltip; decorative icons are `aria-hidden`.
- **Built in M1.5 step 2**: the command palette (`features/shell/command-palette.tsx`) opens with Ctrl+K or Cmd+K (anywhere, even while typing, and with single-key shortcuts off, as it is not one) and from a search button in the top bar. It is a combobox over a grouped listbox: Go to (all projects, each project, the current project's board, list and settings, Settings), Actions (New task and New project where a screen offers them, the three themes, the shortcuts list) and Tasks. A task key opens that task from anywhere (`tasks.getByKey`); inside a project, words search its tasks (`tasks.list` with `q`, 8 results, 150 ms debounce). Searching every project waits for the server. Dialogs opened by something other than their own trigger return focus to whatever had it (`useReturnFocus`), which also fixed focus after "Stay" in the leave question.
- **Built in M1.5 step 1**: `?` opens the shortcuts list (`features/shell/shortcuts-sheet.tsx`), whose keys come from `KEY_BINDINGS`, so it cannot drift; it also opens from the account menu and Settings. `j` and `k` are single-key shortcuts (off with the others); Down, Up, Left and Right are not, so they always work, but only while a task link has focus, so menus and inputs keep their own arrow keys (`features/tasks/keyboard-nav.ts`). While a board card is picked up, the arrows move the card. `LeaveGuardProvider` wraps the Navigation: a page marks unsaved edits with `useLeaveGuard(dirty)`, and leaving it asks first.

- **Built in M1 step 3**: below 1024 px the sidebar is a slide-in menu (tablets included, a simplification of DESIGN.md 6.2); the "Hide sidebar" choice is stored under `opentrack.sidebar`. Search and "New task" in the top bar arrive with step 5. Demo-only actions (reset) reach screens through `DemoControlsProvider`, so the real app simply leaves them out.

### 4.2 Project index (`/projects`)

Grid/list of projects with name, key, open/total tasks (requested with `includeCounts` on this page only), archived toggle. Empty state (DESIGN.md section 9): icon, one-line heading, one sentence, and two actions: **"Create project"** (form inline) and **"Start from a template"**. Templates (**M1**): "Client project" (statuses Backlog, To do, In progress, Waiting on client, Done; sample tasks such as "Send proposal", "Collect feedback", "Send invoice") and "Personal to-dos" (the four defaults, a few sample tasks). Templates are data in `src/shared/templates/` and are applied through the normal repository calls (create project, then create tasks), so they work the same on mock and real data; a bulk endpoint can replace the loop later. `ProjectForm`: name, key (auto-suggested from name, uppercase, 2-10 chars, uniqueness error from server `key_taken` shown on the field), color picker (preset swatches), description.

### 4.3 List view

- **Table** with sticky header; columns: Key, Title (+ label chips, subtask progress `2/5`), Status (inline select), Priority (inline select), Assignee, Due, Updated. Column visibility toggle persisted in `localStorage` per project (**M1.5**).
- The **title is a real link** (`<a href>` built by `lib/nav`, pointing at `?task=WEB-12`), so Cmd/Ctrl+click and middle-click open the task in a new tab. Long titles truncate (`min-w-0` + ellipsis) with the full title in the drawer.
- Grouping: status in M1; none / priority / assignee in **M1.5**. Group header shows count; groups collapse (state in URL `collapsed=`).
- Sorting by clicking headers (updates `sort`/`dir` in URL). Drag-to-reorder only when `sort=board` (the default: status order, then position; R3) and grouped by status (otherwise disabled with a tooltip).
- Inline edits (status/priority/assignee/due) commit optimistically.
- Pagination: infinite scroll per group via `useInfiniteQuery` + IntersectionObserver sentinel (a first page of 25, then pages of 50; M1.5 step 7). From M1, rows use `content-visibility: auto` with `contain-intrinsic-size` (36 px desktop, 48 px touch) so off-screen rows cost almost nothing. **Changed in M1.5 step 7**: table rows cannot have `content-visibility`, so each group is an ARIA table (`role="table"`, `rowgroup`, `row`, `columnheader`, `cell`) of `div` rows; the roles, names and columns are the same. Full virtualisation was measured as not needed (docs/PERFORMANCE.md).
- Selection (bulk actions, built 2026-11-05): a checkbox on each row and each group's header (every task shown in the group; mixed when some are). While tasks are selected a bar at the bottom of the list (above the phone's add bar) offers Status, Priority, Delete (one confirmation) and Clear; each action runs the single-task calls one after another (`runEach`), clears the selection and offers Undo that reverts each task. The selection belongs to its project and an archived project has none.

- **Built in M1.5 step 3**: "Group by" (status, priority, none; `group=` in the URL, default status) and "Columns" (key, status, priority, assignee, due date, updated; the title always shows; kept per project in `localStorage` under `opentrack.columns.<projectId>`) sit above the groups. Priority groups run Urgent to No priority, with counts from one `tasks.counts(filter, "priority")` request; not grouped, one "All tasks" group. Outside status grouping, the status filter becomes `statusIds` in the task filter. Quick add in a priority group gives the task that priority in the first status; `c` goes to "No priority". Group headings now read "Backlog, 2" to screen readers (one hidden label), like the board's columns. Grouping by assignee waits for members (M2.5).
- **Built in QA round 1** (docs/reviews/2026-10-22-qa-ux-audit.md): filter buttons name their choice ("Priority: High", "Priority: Urgent +1"); quick add's Shift+Enter creates and opens the task; deleting a task offers Undo (`tasks.restore`, history "Restored the task"); the tab title names the page (`useDocumentTitle`, which re-applies itself when Next.js writes the metadata title later); board columns share the width between `--width-column-min` and `--width-column-max`, and the board fills the page's height so its scrollbar sits at the bottom; a card's menu has Open (after the menu closes, so the drawer keeps focus), Copy link and Delete; the drawer's due date reads like other dates.
- **Built in M1.5 step 9**: below 768 px the filter bar is the search field and one Filters button (its name says how many filters are on); the button opens the sheet with Status, Priority, Labels, Due date and, in the list, Group by and Columns (`ListViewOptions`), plus Clear filters. Choices still live in the URL. The command palette's contents (`palette-body.tsx`) load the first time it opens.
- **Built in M1 step 4**: list columns respond to the list's own width (container queries), because the drawer can take half the screen: title, priority (icon) and due date always; key and status from 672 px; assignee and updated from 896 px. The drawer is non-modal beside the list from 1280 px and a modal panel below that. Dropdown menus are non-modal (axe `aria-hidden-focus`). Title and description share `useTextAutosave` (queue, 800 ms debounce, flush on blur and close, conflict banner, `beforeunload` guard, and a "close without saving?" confirmation after a failed save); other fields use `useTaskEdit` (optimistic, rolled back with a notification on failure).

### 4.4 Board view

- One **column per status** in project order, each with header (name, count from the board response, `+` quick-add) and a scroll container of cards; horizontal scroll for the board; column widths per DESIGN.md section 5.2. Board and column scroll containers use `overscroll-behavior: contain` and `touch-action: pan-x pan-y` so drag and scroll don't fight.
- **Phones (< 768 px)**: the list view is the default; the board shows **one column at a time** with a segmented column switcher at the top; swiping between columns is an extra, never the only way (DESIGN.md section 6.2).
- The board loads with **one request** (`qk.board`, R31) returning the first 30 cards and the count of every column. "Load more" in a column (sentinel at the bottom) uses `qk.column` (`tasks.list` with `statusId` and a cursor). A window-focus refetch therefore costs one request, not one per column. The header count comes from the board response, not the loaded length.
- **Card** content: key, title (2-line clamp), labels (max 3 + "+n"), priority icon, due chip (red when overdue, amber when due within 2 days; uses client local date), assignee avatar, subtask progress. Click or `Enter` opens the drawer. The card is a **real link** (`<a href="?task=WEB-12">` via `lib/nav`) and a single focusable element with no nested interactive elements; native link dragging is disabled (`draggable={false}`) so dnd-kit owns the drag, and the pointer activation distance keeps a click a click. Its accessible name reads "WEB-12, Title, status In progress, priority High, due 3 Nov".
- Filters apply to all columns (same `TaskFilter`); when filters are active, drag-reorder is **disabled within a column** (positions in a filtered view are ambiguous) but cross-column status change remains allowed (it drops at the end of the target column's filtered view -> server places relative to visible neighbours).

### 4.5 Task drawer

- **Added after the MVP:** Repeat in the property grid (S53-06); Copy link in the header (S49-01); Duplicate beside Delete (S52-01). Cards and list rows show a repeat mark; quick add takes `*weekly` and the other repeats (S54-03). The Upcoming screen (`/upcoming`, S50) lists what is due across projects, with a checkbox that marks a task done and Undo (S51-01); the sidebar shows the overdue count (S51-02).

- Right-side drawer (full-screen sheet on phones, padded with `env(safe-area-inset-*)`) opened via `?task=WEB-12`. Closing removes the param; browser back closes it. Deep link works on first load (fetch by key). The drawer's scroll area uses `overscroll-behavior: contain`.
- Sections: title (inline editable heading), status & priority & assignee & due & labels (property grid), description (markdown textarea with preview toggle in v0.1; **built in M1.5 step 5** as Write and Preview tabs, Write first, Preview first in archived projects; markdown headings start at h3 under the drawer's own headings), subtasks (add inline, check off, progress), activity feed (collapsed by default, loads on expand). From **M2.5** the activity feed becomes a **timeline** merging comments and activity (oldest first, composer at the bottom, "edited" and "deleted" markers). **Built (M2.5 step 3)** as a Comments section above History instead of one merged list, so history still loads only when opened.
- Autosave: field-level commits on blur/Enter; "Saving…" / "Saved" indicator inside an `aria-live="polite"` region. **Only title and description carry `textVersion` (R2)**; status, priority, assignee, due date and labels are last-write-wins and never conflict, and a drag never invalidates the open drawer. On `version_conflict` for a text field, show a non-blocking banner "Updated elsewhere: [Reload] [Keep my change]" (Keep re-sends with the server's current `textVersion`). **Text saves are queued per task (R23)**: title and description share one `textVersion`, so each save waits for the previous one and uses the version it returned. Without the queue, a debounced description save racing a title save would conflict with the user's own edit.
- Description edits debounce 800 ms and also flush on blur/close. While a save is pending or failed, navigation is guarded twice: a router guard inside the app and `beforeunload` for tab close or reload.
- Delete: confirm dialog; on success, close drawer, remove from caches, show toast with no undo in v0.1 (soft delete exists server-side; restore UI is post-MVP).

### 4.6 Quick add

Top of each list group / column and global (`c`). Single-line title input with placeholder "Add a task… e.g. Send invoice to Asha"; **`Enter` creates and keeps the input focused for rapid entry**, `Esc` cancels. The input is focused automatically only on fine-pointer devices (no keyboard pop-up on phones), and has `autocomplete="off"`. Supports lightweight inline tokens: `!high` / `!1..4` priority, `#label`, `@me`, `^tomorrow` / `^2026-11-03` due. Parsing is a pure function (`parseQuickAdd(text)`) with unit tests; unknown tokens stay in the title. The submit button/Enter is guarded while the create request is pending to avoid duplicates (until server idempotency exists). **M1 ships title-only quick-add; the token parser is M1.5.** **Built in M1.5 step 4**: `parseQuickAdd` lives in `src/shared/domain/quick-add.ts` (so a server feature can reuse it); `!urgent`, `!high`, `!medium`, `!low` or `!1` to `!4`, `^today`, `^tomorrow`, a weekday (`^friday` or `^fri`, the coming one, today included; added in exploratory round 1) or `^YYYY-MM-DD`, `#label` (existing labels only, ignoring case; `-` and `_` match spaces) and `@me`. A line under the field says what the shortcuts will do (it also describes the field for screen readers); text made only of shortcuts creates nothing and asks for a title. The keyboard shortcuts list has a "While adding a task" group.

### 4.7 Project settings

In M1 the four default statuses are fixed; the statuses editor and labels manager below are **M2.5** (required for v0.1). **Built ahead of M2 (M2.5 step 2)**: `statuses-section.tsx` in project settings. Rows drag by a handle (mouse, touch and keyboard, with spoken positions; `@/lib/drag` holds the thresholds shared with the board) and also have Move up and Move down in their menu; a move shows at once and the saved order replaces it. Names edit in place like labels; the category is a menu; Delete opens a dialog that counts the status's top-level tasks and asks where they go (subtasks move too). Repository: `statuses.update(id, { name?, category?, version })` and `statuses.remove(id, { moveTasksTo })`; history shows "Moved from A to B when A was deleted". Statuses editor (list with drag handles, rename inline, category select, delete with "move tasks to" dialog), archive/unarchive, project colour/name/description, labels manager link.

### 4.8 Workspace settings

**Built ahead of M2 (M2.5 step 1)**: the labels manager is a Labels section in Settings (`labels-section.tsx`): each label with its colour swatch (the choice saves when the colour popover closes, so arrow keys save once), its name edited in place (Enter or leaving the field saves, Escape restores; empty and duplicate names are refused inline), how many tasks use it, and Delete with a confirmation naming the label and the task count. Focus moves to the new-label field after a delete (`ConfirmDialog returnFocusTo`). Repository: `labels.list({ includeCounts })`, `labels.update(id, { name?, color?, version })`, `labels.remove(id)`; label queries now refresh with the task queries, as their counts follow task changes.

Workspace name; profile (name); theme preference; **Export data** button (downloads JSON via anchor to `/api/v1/export`); in demo mode: "Reset demo data". **Members (M2.5)**: list with roles, change role, remove member, transfer ownership (owner only), create a single-use invite link (role chosen, expiry shown, copy button; the link is shown once), revoke pending invites. `/invite/[token]` checks the link, then lets the invitee create an account (or sign in) and join. **Destructive actions always confirm** in a dialog that names the object and the action ("Remove Asha from the workspace?" / "Remove member"): removing a member, revoking an invite, transferring ownership, deleting a label or status, archiving a project.

### 4.9 Setup and login

`/setup` (only if `needsSetup`; shows token field when required), `/login`. Forms with react-hook-form + zod, field-level server errors, password rules (>= 10 chars, no composition rules; show strength hint), submit disabled only once the request starts, focus first invalid field. Field attributes: email `type="email" autocomplete="email" spellCheck={false}`; password `autocomplete="current-password"` (login) or `"new-password"` (setup, invite); name `autocomplete="name"`; setup token `autocomplete="off" spellCheck={false}`. **Paste is never blocked** (passwords and tokens are pasted). Login errors are generic ("Email or password is incorrect") and honour `Retry-After` on 429 with a countdown message.

---

## 5. State management details

### 5.1 URL state schema (`useFilters`)

| Param | Values | Default |
|---|---|---|
| `q` | string | - |
| `status` | status id(s) comma-separated | - |
| `priority` | `0-4` comma-separated | - |
| `assignee` | user id, `me`, `none` | - |
| `label` | label id(s) | - |
| `due` | `overdue`, `today`, `week`, `none`, or `from..to` | - |
| `sort` / `dir` | `board`, `updated`, `due`, `created`, `priority` / `asc`, `desc` | `board` / `asc` |
| `group` | `status`, `priority`, `assignee`, `none` | `status` |
| `task` | task key | - |
| `collapsed` | group ids | - |

Parsing/serialising via a single zod-backed helper (`lib/url-state.ts`); invalid values are dropped silently; filter changes use `router.replace` (no history spam), opening a task uses `router.push` (back closes drawer). The `TaskFilter` passed to repositories is derived from these params plus the route's project.

### 5.2 Ephemeral UI state

Zustand store (or context) only for: drag state (active id, over id), command palette open, sidebar collapsed, toasts. Nothing server-derived goes in it.

### 5.3 Auth/session

`(app)/layout.tsx` (server component) calls `getRequestContext()` and the session service **directly on the server** (no HTTP self-call; R13); unauthenticated -> redirect to `/login?next=...` (validated as a same-origin path); `needsSetup` -> `/setup`. A client `SessionProvider` holds `me` (in the static demo, a fixed local demo user; there is no server). A global `onError` for queries/mutations handles `401` by clearing caches and redirecting to login with a toast ("Session expired").

---

## 6. Drag and drop (the riskiest UI piece)

### 6.1 Library and sensors

`@dnd-kit/core` + `@dnd-kit/sortable`; sensors: `PointerSensor` (activation distance 6 px to allow click), `TouchSensor` (delay 200 ms, tolerance 8 px) and `KeyboardSensor` with the sortable coordinate getter. Screen-reader announcements customised ("Picked up WEB-12. Over column In Progress, position 3 of 7.").

- **Built in M1 step 6 (deviations from the text above):** `MouseSensor` instead of `PointerSensor`, because touch also fires pointer events and would start a drag before the long press (dnd-kit's advice when combining with `TouchSensor`). Collision picks what is under the pointer (a card before its column), falling back to closest corners for the keyboard; droppables are measured continuously. Left and right arrows move a card to the neighbouring column (a small coordinate getter), up and down use the sortable default. Moves that are still saving are shown as an overlay on the fetched columns (`applyMoves`) instead of patching the query cache; on settle the task queries are refreshed and the overlay entry removed (on failure: removed, then a toast with Retry). Columns grow with their cards and the page scrolls vertically; only the board scrolls sideways.

### 6.2 Non-drag alternative

Card/row menu "Move to…" -> status submenu, plus `Move up/down` for same-column reorder, plus keyboard shortcuts in the drawer (`s` change status). Required for accessibility and used by touch devices where drag is awkward.

### 6.3 Algorithm

State during drag: `activeId`, `overContainer` (status id), `overIndex`. On `dragOver`, a **preview-only** local reorder is applied (items shown in the target column) without touching the query cache; on `dragEnd`:

1. Determine `toStatusId` and the neighbours in the **currently loaded** target-column list after the placement: `afterId = items[idx-1]?.id ?? null`, `beforeId = items[idx+1]?.id ?? null`.
2. Compute an **optimistic position** locally with `generateKeyBetween(after.position, before.position)` (same helper as the server) so the card stays in place after the cache update. **Guard (R26)**: if the neighbours are not strictly ordered (equal keys can exist briefly), skip the optimistic key and place the card by index only; the server's response supplies the real position. The helper throws on non-ordered input, so this guard is mandatory.
3. Optimistic cache update (`setQueryData`) **only** on the source and target board-column caches (the board query's columns and any loaded `qk.column` pages): remove from source, insert at index in target, adjust counts, mark task `pendingMove`. Every other cached query that may contain the task (list views, filtered or search results, the task detail) is **invalidated on settle, not patched** (R11 frontend counterpart): no client-side filter-predicate evaluation. This keeps the cache logic small; smarter patching can come later if measurements justify it.
4. Fire `tasks.move(id, { statusId, afterId, beforeId })`.
5. On success: replace the task with the server's version (authoritative `position`), clear `pendingMove`.
6. On failure: roll back the snapshot taken in `onMutate`, show an error toast with Retry; on `409/404` additionally invalidate the affected columns (task may have been deleted elsewhere).
7. **Per-task mutation queue**: if the same task is moved again while a move is in flight, the second move waits for the first (a `Map<taskId, Promise>` chain) so server operations apply in order; moves of different tasks run concurrently.

Edge cases: dropping into an empty column (after/before both null); dropping at the unloaded tail of a paginated column (placed after the last *loaded* task - server clamps and may place it earlier than the true end if more pages exist; acceptable and documented, since subsequent refetch shows server truth); drop on the same position (no request); drag cancelled with Esc (no state change); filters active (same-column reorder disabled per 4.4).

---

## 7. Forms and validation

- react-hook-form with `zodResolver` using the **same** input schemas as the API (`CreateTaskInput` etc.), so client and server validate identically.
- Server field errors (`errors[]` with `path`) map back onto form fields via `setError`.
- Controlled inputs for rich widgets (selects, date picker); native inputs elsewhere.
- Date picker: accessible popover calendar, manual typing in `YYYY-MM-DD` or locale format, "Today/Tomorrow/Next week" presets; stores `YYYY-MM-DD` strings only (no `Date` objects across the boundary, avoiding timezone shifts).
- Submit buttons: `isPending` state, prevent double-submit, `aria-busy`.

---

## 8. Design system and styling

All values (colours, fonts, sizes, radius, elevation, z-index, icons, motion, component looks) are defined in **[DESIGN.md](DESIGN.md)**; this section only lists how they are wired.

- **One source for design values**: `src/theme/tokens.css` defines every variable (`:root` light, `.dark` dark). `globals.css` imports it and maps the variables to Tailwind utilities with `@theme inline`, so `bg-surface`, `text-muted`, `rounded-control` and so on all resolve to variables and a change in `tokens.css` reaches every component. The real app's root layout then links `/theme.css` (operator overrides, DESIGN.md section 0) after the built-in styles.
- **Component layering**: `components/ui` primitives are presentational only (props in, markup out, no data fetching); each has one `cva` variant definition built from token classes, so sizes and styles are changed in one place per component. Feature components (`features/*`) compose primitives and talk to repositories through hooks; screens compose features and read route state through `lib/nav`.
- **Theme** (`src/lib/theme/`): the preference (System / Light / Dark) is stored in `localStorage` (`opentrack.theme`). An inline script in `<head>` (`InlineScript`, following Next.js's "preventing flash before hydration" guide) sets the `.dark` class while the HTML is parsed, before the first paint; `color-scheme` comes from the matching block in `tokens.css`. `ThemeProvider` reads the preference and the operating-system setting through `useSyncExternalStore` (server default during hydration, real values right after), re-applies the class after hydration (React Strict Mode clears it on its development remount), follows operating-system changes and other tabs, and sets `<meta name="theme-color">` from the computed `--canvas` token. An end-to-end test blocks all JavaScript bundles and still sees the stored theme, which proves there is no flash.
- Fonts: Geist Sans and Geist Mono, self-hosted via the `geist` package and `next/font` (no requests to font services); system fallbacks for other scripts.
- Icons: Phosphor (`@phosphor-icons/react`), regular weight.
- **Components** are our own code in the shadcn style (owned files, one `cva` definition each, token classes only), built on **Radix primitives** from the `radix-ui` package: Dialog (dialogs and the Sheet/drawer), AlertDialog (ConfirmDialog: focus starts on Cancel, outside clicks never confirm) and Toast. The shadcn CLI is not used: its `init` rewrites the global stylesheet and tokens, which would break the single theme source.
- Primitives (build order): Button, IconButton, Input, Textarea, Select, Combobox, Checkbox, Badge/LabelChip, Avatar, Tooltip, Popover, Dialog, Drawer/Sheet, DropdownMenu, Tabs, Toast, Skeleton, EmptyState, Kbd, CommandPalette. Each appears in the kitchen-sink screen (`/dev/ui` in dev builds; a hidden route in the demo) in every state, both themes, desktop and touch sizes.
- Lint rules: no colour values (hex, `rgb()`, `hsl()`, `oklch()`) or Tailwind palette classes (`bg-blue-600`) outside `src/theme/tokens.css`; no `transition-all` / `transition: all`; no `lucide-react` imports; no `dangerouslySetInnerHTML` outside the markdown renderer; no `process.env` outside `server/config`.
- Global CSS: `touch-action: manipulation` on interactive elements, `-webkit-tap-highlight-color` set to transparent with a visible pressed state instead, `scroll-margin-top` on anchor targets under the sticky top bar.

---

## 9. Accessibility checklist (acceptance criteria for M1)

- Landmarks: `header`, `nav`, `main`; skip-to-content link; one `h1` per page; headings in order.
- Focus: visible `:focus-visible` ring (DESIGN.md section 9); drawer/dialog trap focus and restore it to the opener; `Esc` closes; sticky headers never cover the focused element.
- Board/list are exposed as groups with `aria-label`s and counts; cards have accessible names "WEB-12, Title, status In progress, priority High, due 3 Nov".
- Color is never the only signal (priority and overdue also have icons/text).
- Contrast: the unit test recomputes every pair in DESIGN.md section 3.8 from the token file.
- Targets 44 px on touch, at least 24 px with a fine pointer; no hover-only functionality.
- Icon-only buttons have `aria-label`; decorative icons `aria-hidden`; saving state, toasts and form errors are announced via `aria-live="polite"`.
- Single-key shortcuts can be turned off and never fire while typing (WCAG 2.1.4).
- Zoom is never disabled; screens work at 320 px width and 200% text size.
- axe automated checks in Playwright on: projects, list, board, drawer open, dialogs.
- **Built in M1 step 7**: the page keeps `--scroll-clearance-top` (top bar) and, on phones, `--scroll-clearance-bottom` (quick-add bar) clear as `scroll-padding`, so focus scrolling never hides the focused control. `input:focus-within` shares the focus ring, because Chrome's date field moves focus to an inner calendar button that does not match `:focus-visible`. Form dialogs open in their first field. A board card opens on Enter even straight after a keyboard drop (only pointer clicks are treated as the end of a drag). axe now also covers the not-found, empty, no-match and error states, phone layouts and every confirmation and menu (S7-02).

---

## 10. Performance plan

| Concern | Technique | Budget |
|---|---|---|
| Initial load | RSC shell, route-level splitting, dnd/virtual libs loaded only on board/list routes | JS for list route <= 200 KB gz |
| Large lists | `content-visibility: auto` on rows from M1, pages of 50, per-column pagination, memoised row/card components keyed by `id` + `updatedAt`; TanStack Virtual (M1.5) only if measurements need it | 60 fps scroll with 5,000 seeded tasks |
| Drag | DragOverlay for the moving card; columns re-render only when their ids change | <16 ms frame during drag in a 100-card column |
| Re-renders | Fine-grained selectors, `React.memo` on cards/rows, stable callbacks | React Profiler check in the perf test |
| Network | Prefetch project + first page on sidebar hover; dedupe via Query | Time-to-interactive on board < 1.5 s on mid laptop (local API) |
| Images | None in MVP except avatars (initials fallback, no remote fetch by default; explicit width and height) | - |
| Fonts | Geist via `next/font` (preloaded, `font-display: swap`, subset to Latin) | No layout shift from font swap |

**Built in M1.5 step 7** (docs/PERFORMANCE.md has the numbers and the command, `npm run test:perf`): the React Compiler; row menus and the row's due date mount when first used; memoised rows that take new pages and list state through `useDeferredValue`; a first page of 25 per group; list groups as ARIA tables of `div` rows so `content-visibility` works; `zod/mini`; the board, Settings, project settings and the gallery load when opened. Budgets are checked on a 4x CPU slowdown. Virtualisation is not needed at these sizes. The demo's list page is 310 KB of JavaScript (gzip) against a demo budget of 330 KB; the 200 KB list-route budget above is re-measured for the real app in M2.

---

## 11. Internationalisation

- `lib/i18n.ts`: `t(key, params?)` over a JSON catalog (`messages/en.json`); ICU-style plurals via `Intl.PluralRules`; all user-visible strings go through `t` from day one. An ESLint rule flagging untranslated JSX string literals is added in **M1.5 as a warning**, not an error, to avoid slowing early work. **Built in M1.5 step 6**: `react/jsx-no-literals` (JSX text and `{"…"}` children) plus a small local rule for the `aria-label`, `placeholder`, `title`, `alt` and `label` attributes, both warnings, on `src/**/*.tsx` except tests; separators such as `/` and `·` are allowed (`ALLOWED_TEXT` in eslint.config.mjs). The app had no such text when it was added.
- Dates/numbers via `Intl.DateTimeFormat`/`NumberFormat` with the browser locale (from `navigator.languages`, never from IP); RTL-safe layout by using logical CSS properties (`ms-*`, `me-*`, `ps-*`). Relative times ("2 days ago") render on the client only, so server and client never disagree during hydration.
- Task keys, project keys, the product name and code snippets carry `translate="no"` so browser translation doesn't garble them.
- Copy follows DESIGN.md section 10 (sentence case, glossary, "…" not "...", no em-dashes, no exclamation marks).
- Community adds locales by contributing a catalog file; fallback to English per key.

---

## 12. Error handling and resilience

- **Boundaries**: root `error.tsx`, per-route `error.tsx` with "Try again" (re-runs the query) and a collapsible technical detail including `requestId`.
- **Toasts** for transient mutation failures (with Retry when safe), rendered in an `aria-live="polite"` region; inline field errors for validation; banner for conflicts; full-page states only for auth and 404.
- **Offline**: banner and disabled mutations when `navigator.onLine` is false; queries show stale data with a "Showing cached data" chip.
- **Message mapping**: `toUserMessage(ApiError)` maps codes to friendly strings (e.g. `project_archived` -> "This project is archived. Unarchive it to make changes.").
- **Version skew (R32)**: a `ChunkLoadError` or failed dynamic import after a deploy triggers one full page reload (guarded by a `sessionStorage` flag to avoid loops). API responses carry `X-App-Version`; a mismatch with the loaded bundle shows a non-blocking "New version available - reload" banner.
- **Logging**: no client telemetry by default; a `window.onerror` hook only logs to the console in dev.
- **Built in M1 step 7 (demo)**: the demo is one page, so instead of `error.tsx` files an `ErrorBoundary` around the screen shows "This page ran into a problem" with Try again (which resets the queries) and the error message under "Technical details"; going to another page clears it, without remounting screens otherwise. Every screen and panel that loads data shows the same `LoadError` row (message and Try again). The offline banner and the version-skew reload need a server and real deployments, so they move to M2 and M3.

---

## 13. Security (frontend-specific)

- Markdown rendering via a sanitising pipeline (`remark`/`rehype` with `rehype-sanitize`; no raw HTML; links get `rel="noopener noreferrer nofollow"` and open in a new tab); the renderer is the **only** place `dangerouslySetInnerHTML` is allowed (lint rule).
- No tokens in `localStorage` (session is an HttpOnly cookie); demo data in `localStorage` contains no secrets.
- `next` redirect parameters validated as same-origin relative paths.
- CSP-compatible: no inline scripts except the nonce-bearing theme bootstrap; no `eval`. A nonce-based CSP forces dynamic rendering, so the **static demo build** cannot use it: `build:demo` emits a hash-based CSP (`<meta http-equiv="Content-Security-Policy">` with the SHA-256 of the unchanging theme bootstrap script) instead (R14).
- Clipboard/paste: pasted HTML is stripped to text in the description editor.
- **Built in M1.5 step 5 (deviation)**: descriptions render with `react-markdown` and `remark-gfm` (`components/markdown-text.tsx`), which builds React elements, so no `dangerouslySetInnerHTML` is needed at all; raw HTML shows as text (react-markdown's default without `rehype-raw`, guarded by a test), `javascript:` links are dropped, links open in a new tab with `rel="noopener noreferrer nofollow"`, and images are shown as links so a description never loads anything from elsewhere. The renderer loads the first time Preview opens (`next/dynamic`).
- **Built in M1 step 7**: Next.js also writes inline scripts (its flight data), not only the theme bootstrap, so `scripts/add-demo-csp.mjs` hashes every inline script of each exported page after the build and puts the policy first in `<head>`. No `unsafe-inline` for scripts and no `unsafe-eval`; styles allow inline attributes (prerendered colour dots). zod normally probes for `eval`; `src/shared/zod.ts` turned that off (`jitless`). **Changed in M1.5 step 7**: schemas use `zod/mini` (lint enforces `import * as z from "zod/mini"`), whose objects never generate code, so the probe and `src/shared/zod.ts` are gone. Replace navigations use `location.replace` instead of `history.replaceState`, which Next.js patches and later rewrites with its own copy of the URL.

---

## 14. Testing plan (frontend)

| Layer | What | Tools |
|---|---|---|
| Pure units | `parseQuickAdd`, URL-state parse/serialise, ordering helpers, due-date chip logic, `toUserMessage`, template application, contrast of every token pair in DESIGN.md section 3.8 | Vitest |
| Component | TaskCard states, FilterBar -> URL, QuickAdd keyboard flow, Drawer autosave + conflict banner + text-save queue (title and description saved back to back never conflict), StatusEditor delete dialog, Timeline merge | Vitest + Testing Library + user-event |
| Navigation adapter | Same screen tests run under both `lib/nav` implementations | Vitest |
| Repository conformance | Same scenarios against `LocalRepository` (and `HttpRepository` in M2) | Vitest |
| Drag logic | `dnd.ts` pure functions: placement -> {statusId, afterId, beforeId}; optimistic cache transform; rollback; per-task queue ordering | Vitest (no DOM) |
| E2E | Golden path; keyboard-only move; persistence across reload; filter via URL deep link; conflict scenario (two tabs); mobile viewport smoke; **demo build**: create a project, open its board, refresh, deep link; **M2.5**: invite, accept in a second browser context, assign, comment | Playwright (Chromium, plus WebKit/Firefox smoke nightly) |
| Accessibility | axe on key screens; keyboard-only run with shortcuts turned off | Playwright + `@axe-core/playwright` |
| UI guidelines review | `web-design-guidelines` skill run over `src/` (from M1 step 7, then before each release) | Agent review |
| Visual (optional, post-v0.1) | Screenshot diffs of `/dev/ui` kitchen sink | Playwright snapshots |

---

## 15. M1 build sequence (each step ends with something visible)

Scope is deliberately cut (R8). Estimate: **3-4 weeks for one full-time developer**. Everything marked M1.5 or M2.5 in this document is excluded.

1. **Foundation and demo-build spike (R20)**: Next.js app, `lib/nav` with the hash implementation, the demo entry (`page.demo.tsx`) and `build:demo`, proven on a static host (create a route client-side, refresh, deep link) **before anything else is built**; then the DESIGN.md tokens in `globals.css`, Geist fonts, Phosphor icons, theme bootstrap, the first `components/ui` batch restyled to DESIGN.md (Button, Input, Dialog, Drawer, Toast, Skeleton, EmptyState), kitchen-sink screen. *Visible: a published static page that survives refresh, plus the component gallery in light/dark, desktop and touch sizes.*
2. **Contract + shared domain + local data**: `src/shared` zod schemas; `src/shared/domain` rules (ordering, subtask depth, completion, text-version checks) with unit tests; `LocalRepository` (storage only) with seed data; `RepositoryProvider`; query client. *Visible: dev page showing seeded data; tests green.*
3. **Shell + projects**: sidebar, topbar, project index, create/edit project, **"Start from a template"** (2 templates), project layout with view tabs, realistic seed data (DESIGN.md section 10). *Visible: navigable app with project CRUD in browser storage.*
4. **List view + task drawer**: table grouped by status, sorting (`board` default), inline edits, drawer with autosave, labels (pick existing or create inline), subtasks, activity. *Visible: a usable task manager.*
5. **Title-only quick-add, basic filters and search** (status, priority, label, due, text), **core shortcuts** (`c`, `/`, `Enter`, `Esc`). *Visible: fast capture and narrowing.*
6. **Board view + drag-and-drop**: pointer, touch and keyboard sensors, "Move to…" menu, optimistic updates limited to board columns, per-column pagination, the phone one-column pattern. *Visible: the Kanban moment; record a short muted demo video for the README.*
7. **Essentials pass**: empty/error/loading states, keyboard and focus checks, contrast, responsive (tablet/phone), hash-based CSP in the demo build, and a **`web-design-guidelines` review of the code** with every finding fixed or recorded.
8. **Demo gate**: logo, favicon and a one-page landing page (DESIGN.md sections 12-13) linking to the published static demo; positioning statement; feedback from 5-10 target users; decide go / adjust / stop.

**M1.5 (optional polish, any time after the Demo gate):** command palette, `?` shortcuts sheet, alternate groupings, column visibility, virtualisation if measurements need it, quick-add tokens, i18n lint warning, a `redesign-existing-projects` audit pass.

**M2.5 (required for v0.1):** members page and invite links, `/invite/[token]` flow, timeline with comments, real assignee picker, statuses editor, labels manager, full accessibility audit with axe on every screen.

M2 then adds the real Next.js route tree as thin wrappers around the M1 screens, swaps `LocalRepository` for `HttpRepository` behind the provider, introduces the repository conformance suite against both implementations, adds login and setup screens (with the setup-token field), and replaces optimistic positions with the server's authoritative ones.

---

## 16. Open frontend decisions (defaults assumed)

| Decision | Default | Revisit when |
|---|---|---|
| Rich-text editor | Markdown textarea + preview | Users request WYSIWYG (swap behind `DescriptionField`) |
| Date picker library | Headless custom on `react-day-picker` | Bundle size or a11y issues |
| State lib for ephemeral UI | Zustand (tiny) | If context suffices, drop the dependency |
| Table implementation | Hand-built with TanStack Virtual (not a full grid lib) | Need resizable/reorderable columns |
| Command palette | `cmdk` | Feature creep; can hand-roll |
| Static demo hosting | Provided build only; hosting is the project/community's choice | - |
| Mock backend implementation | `LocalRepository` (storage) over `src/shared/domain` (rules) | Evaluate PGlite if the two implementations drift despite the conformance suite |
| Demo build tool | Next.js static export with a `pageExtensions` switch and hash routing | If the M1 spike fails: a separate Vite build of the same screens |
| Icons | Phosphor, regular weight (DESIGN.md section 7) | Never mix families |
| Fonts | Geist Sans + Geist Mono, self-hosted (DESIGN.md section 4) | If a needed script renders poorly, add a matching Noto font |
| Primary button style | Ink (near-black / near-white), accent kept for selection and focus (DESIGN.md section 3.3) | Demo feedback says buttons are hard to spot |
