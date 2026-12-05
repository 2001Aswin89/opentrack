# Test Plan

How every build step is verified. HLD section 15 sets the test levels, LLD-frontend section 14 and LLD-backend section 11 list the tools and the hard backend cases. This document adds the part they leave open: **for each step, the exact scenarios its finished output must handle, written before the step is built, each with a test that proves it.**

## 1. The rule

1. **Scenarios first.** Before a step starts, its scenario list in section 5 is complete. The scenarios come from what the step is planned to deliver (PLAN.md, LLD-frontend section 15, the LLD sections the step implements). Nothing is invented during the build to fit what got built.
2. **Every scenario gets a test.** A scenario is covered when an automated test exercises it and passes. Each test name carries its scenario ID (for example `S4-07 a stale title edit shows the conflict banner`), so coverage can be checked by searching for the ID.
3. **Manual only when automation is impossible.** A few checks need human eyes (visual polish, a real phone, screen reader speech). They are marked **M**, written as numbered steps, and the result is recorded in the step's pull request.
4. **A step is done** only when:
   - every scenario of that step has a passing test, or a recorded manual result;
   - every earlier step's tests still pass (nothing is ever deleted to make a step pass);
   - the gate commands in section 4 are green.
5. **New behaviour found during the build** (an edge case, a bug) gets a new scenario ID and a test in the same pull request. A bug fix always comes with a test that fails without the fix.

## 2. Scenario coverage checklist

Every user-facing step is checked against these angles. A scenario list that skips one must say why (for example "no form in this step").

| Angle | Question the scenarios must answer |
|---|---|
| Happy path | Does the main thing work end to end? |
| Validation | What happens with empty, too long, malformed or duplicate input? |
| Business rules | Are the shared domain rules enforced (and by the same code the server will use)? |
| Persistence | Does it survive a reload? Does a deep link open it directly? |
| Concurrency | Second tab (demo) or second user (server): stale versions, simultaneous changes. |
| Empty, loading, error states | What shows with no data and when a call fails? While loading, is it a shimmer shaped like the content (never a spinner or loading text)? |
| Navigation | Back button, real links (Ctrl/Cmd+click), unknown addresses. |
| Keyboard | Can everything be done without a mouse? Is focus moved and restored correctly? |
| Accessibility | axe has no WCAG 2.1 AA violations, in light and dark, including open dialogs and menus. |
| Responsive | Phone (375 px), tablet (768 px), desktop (1280 px); no sideways page scroll; touch targets. |
| Theming | Both themes render; no colour outside `tokens.css` (the design-token guard). |
| Text | Every string comes from `en.json` (type-checked keys). |

## 3. Test levels and where they live

| Level | Tool | Location | Used for |
|---|---|---|---|
| **U** Unit | Vitest | `src/**/*.test.ts`, next to the code | Pure rules, schemas, repositories over the in-browser store, templates, formatting. |
| **C** Component | Vitest + Testing Library + user-event (added in step 4) | `src/**/*.test.tsx` | Complex widgets alone: drawer autosave, quick-add keyboard flow, filter bar to URL. |
| **E** End-to-end | Playwright (Chromium; `golden-path.spec.ts` also in Firefox and WebKit) | `e2e/*.spec.ts` | User journeys in the built static demo (later the full app). |
| **A** Accessibility | Playwright + axe | `e2e/accessibility.spec.ts` | Every screen and every open dialog or menu, light and dark. |
| **I** Integration (M2+) | Vitest + real Postgres | `src/server/**/*.int.test.ts` | Services, SQL, concurrency, migrations. |
| **K** Contract (M2+) | Vitest | `src/client/conformance.test.ts` | The same scenarios against the browser store and the HTTP API. |
| **R** Release (M3+) | Docker Compose, driven by `scripts/release-check.mts` | CI job `release-check` | The shipped compose file on a clean machine: start, upgrade, backup, export. |
| **M** Manual | A person | Step's pull request | Visual review, real devices, screen reader speech. |

## 4. Gate commands (run before every pull request)

```bash
npm run check
```

```bash
npm run build
```

```bash
npm run build:demo
```

```bash
npx playwright test
```

Note: `npx playwright test` reuses a server already running on port 4173, which may be serving an old `dist-demo`. Run `npm run build:demo` first, as above. The golden path also runs in Firefox and WebKit; install them once with `npx playwright install firefox webkit`. Once GitHub Actions runs for this repository, CI runs the same gate on every pull request.

## 5. Scenarios per step

Status for finished steps: **covered** (test exists and passes), **gap** (to be added; see section 6).

### M0: Foundation (done)

| ID | Scenario | Level | Status |
|---|---|---|---|
| S0-01 | Every palette name has fg, bg and dot tokens in light and dark. | U | covered (`src/theme/tokens.test.ts`) |
| S0-02 | Every text and control colour pair meets WCAG AA contrast in both themes. | U | covered (`tokens.test.ts`) |
| S0-03 | No colour, hex value or banned icon set appears outside `tokens.css`. | U (lint) | covered (`scripts/check-design-tokens.mjs`) |
| S0-04 | Token class names known to `cn()` match `globals.css`. | U | covered (`src/lib/cn.test.ts`) |
| S0-05 | `t()` fills parameters and leaves unknown ones untouched. | U | covered (`src/lib/i18n.test.ts`) |
| S0-06 | UUIDv7 ids are valid and time-ordered. | U | covered (`src/shared/ids.test.ts`) |

### M1 step 1: Demo build, routing, theme and base components (done)

| ID | Scenario | Level | Status |
|---|---|---|---|
| S1-01 | A project created in the browser opens on its board and survives a reload. | E | covered (`demo-routing.spec.ts`) |
| S1-02 | A deep link to a project view opens directly in a new tab. | E | covered |
| S1-03 | Project links are real links; Ctrl/Cmd+click opens a new tab. | E | covered |
| S1-04 | An unknown project and an unknown address each show a helpful page with a way back. | E | covered |
| S1-05 | Every route round-trips between path and route; query strings are ignored when parsing. | U | covered (`routes.test.ts`) |
| S1-06 | Creating a project with a key already in use shows the error on the key field. | E | covered |
| S1-07 | An empty name and a malformed key are rejected on the field, before any save. | E | covered (`step1-catch-up.spec.ts`) |
| S1-08 | A chosen theme applies, is remembered, and sets the browser colour. | E | covered (`ui-components.spec.ts`) |
| S1-09 | The stored theme applies before any app code runs (no flash). | E | covered |
| S1-10 | "System" follows the operating-system setting live. | E | covered |
| S1-11 | A theme change in one tab applies in another open tab. | E | covered (`step1-catch-up.spec.ts`) |
| S1-12 | A confirmation dialog starts on Cancel, closes with Escape and returns focus. | E | covered |
| S1-13 | Confirming runs the action and shows a notification. | E | covered |
| S1-14 | The side panel opens with a title and closes from its close button. | E | covered |
| S1-15 | Notifications appear, are announced, and can be dismissed. | E | covered |
| S1-16 | With storage blocked, the demo still works in memory. | U, E | covered (`local-store.test.ts`, `step1-catch-up.spec.ts`) |
| S1-17 | A change in one tab appears in another open tab without a reload. | E | covered (`local-store.test.ts`, `step1-catch-up.spec.ts`) |
| S1-18 | Several changes in one action cost one storage write; a new tab sees them at once. | U | covered (`local-store.test.ts`) |
| S1-19 | The projects page and the component gallery pass axe in both themes. | A | covered |
| S1-20 | Controls are 44 px tall on touch screens and at least 24 px with a mouse. | E | covered (`step1-catch-up.spec.ts`) |
| S1-21 | The gallery shows every component state correctly in light and dark. | M | covered (manual, 2026-10-19: gallery reviewed in light and dark; no issues) |

### M1 step 2: Contract, shared rules and local data (done)

| ID | Scenario | Level | Status |
|---|---|---|---|
| S2-01 | Ordering keys compare like Postgres `COLLATE "C"`; keys between, after and fresh keys are strictly ordered. | U | covered (`ordering.test.ts`) |
| S2-02 | Placing an item after or before a neighbour, or at the end when the neighbour is gone, gives the expected order. | U | covered |
| S2-03 | When neighbours share a key, the column is renumbered and the item still lands in the right place. | U | covered |
| S2-04 | Task keys format and parse (`web-12` to `WEB`, 12); non-keys are rejected. | U | covered (`tasks.test.ts`) |
| S2-05 | Subtasks: same project only, one level deep, parent not deleted. | U | covered |
| S2-06 | Completion date is set on entering Done, kept within Done, cleared on leaving. | U | covered |
| S2-07 | Title and description edits need the current text version; a stale one is a conflict. | U | covered (`local-tasks.test.ts`) |
| S2-08 | Tasks are numbered per project and numbers are never reused after a delete. | U | covered |
| S2-09 | Statuses, labels and assignees that do not belong are rejected; a rejected update changes nothing. | U | covered |
| S2-10 | History records created, moved and updated entries; description text is never copied, only its length. | U | covered |
| S2-11 | Deleting a task also deletes its subtasks (soft delete). | U | covered |
| S2-12 | Filters: due (overdue, today, this week, none), priority, label, assignee (me, none), text; subtasks hidden by default. | U | covered (`local-task-query.test.ts`) |
| S2-13 | Sorting by due date puts undated tasks last in both directions; priority sorts highest first; paging with a cursor. | U | covered |
| S2-14 | The board returns every status column with its count and first tasks, and applies filters to every column. | U | covered |
| S2-15 | Labels are unique ignoring case; listed by name. | U | covered (`local-repositories.test.ts`) |
| S2-16 | Version-1 data is upgraded to version 2 and saved at once; unknown or corrupt data starts fresh. | U | covered (`seed.test.ts`, `local-store.test.ts`) |
| S2-17 | A first visit gets the sample projects; every entity matches the contract; due dates are relative to today. | U | covered (`seed.test.ts`) |
| S2-18 | Sample data is added once, never on top of existing data, and a second instance finds the same data. | U | covered |
| S2-19 | The first visit shows the sample projects in the browser, once. | E | covered (`sample-data.spec.ts`) |
| S2-20 | The board shows tasks by status with key, labels, overdue date, priority and subtask progress (the preview became the real board in step 6). | E | covered |
| S2-21 | The list groups tasks by status (the preview since step 4 is the real list). | E | covered |
| S2-22 | Neither the list nor the board scrolls the page sideways on a phone. | E | covered |
| S2-23 | Board and list previews pass axe in both themes. | A | covered |

### M1 step 3: Shell, projects, templates and settings (done)

| ID | Scenario | Level | Status |
|---|---|---|---|
| S3-01 | The sidebar lists projects, marks the current one, and can be hidden; the choice survives a reload. | E | covered (`app-shell.spec.ts`) |
| S3-02 | On a phone the menu opens as a panel and closes after choosing a page; no sideways scroll. | E | covered |
| S3-03 | Escape closes the phone menu and returns focus to the menu button. | E | covered (`step3-catch-up.spec.ts`; found and fixed: focus was lost) |
| S3-04 | Breadcrumbs show the path and lead back. | E | covered |
| S3-05 | The skip link moves keyboard focus to the main content. | E | covered (`step3-catch-up.spec.ts`) |
| S3-06 | Icon-only buttons show a tooltip on keyboard focus and have an accessible name. | E | covered (`step3-catch-up.spec.ts`) |
| S3-07 | "New project" saves name, key, colour and description; the project opens on its board. | E | covered (`step3-catch-up.spec.ts`) |
| S3-08 | Cancelling "New project" closes the dialog and the next open starts empty. | E | covered (`step3-catch-up.spec.ts`) |
| S3-09 | The client template adds "Waiting on client" before Done and puts its tasks in their statuses. | U, E | covered (`templates.test.ts`, `app-shell.spec.ts`) |
| S3-10 | The personal template creates its four tasks in the default statuses. | U, E | covered (`templates.test.ts`, `step3-catch-up.spec.ts`) |
| S3-11 | Project counts show open and total top-level tasks. | U, E | covered (`templates.test.ts`, `step3-catch-up.spec.ts`) |
| S3-12 | Project details can be edited; the key is shown but cannot change. | E | covered |
| S3-13 | An edit based on an old version is rejected with a clear message (second tab); the unsaved edit is kept, untouched fields follow the other tab, and it can be discarded. | U, E | covered (`templates.test.ts`, `step3-catch-up.spec.ts`; found and fixed: unsaved edits were wiped) |
| S3-14 | Archiving asks for confirmation, hides the project from Active and shows it under Archived. | E | covered |
| S3-15 | An archived project is read-only (task, status and project changes rejected) and can be restored. | U, E | covered |
| S3-16 | Empty states: no active projects (both actions offered) and no archived projects. | E | covered (`step3-catch-up.spec.ts`) |
| S3-17 | The user menu changes the theme. | E | covered |
| S3-18 | "Reset demo data" asks for confirmation and brings back the sample projects. | U, E | covered |
| S3-19 | Project settings and workspace settings pass axe in both themes. | A | covered |
| S3-20 | The open "New project" dialog, template dialog, phone menu and user menu pass axe. | A | covered (`accessibility.spec.ts`; found and fixed: menus hid the page but left it focusable) |
| S3-21 | When loading projects fails, an error with "Try again" is shown. | E | covered (`loading-states.spec.ts`) |

### Cross-cutting: loading states are shimmers (added 2026-10-18)

Every new screen in later steps adds its own L scenario: its shimmer is shaped like it and appears under `?latency=`.

| ID | Scenario | Level | Status |
|---|---|---|---|
| L-01 | The projects page shows shimmer rows shaped like project rows, then the projects; no spinner and no visible loading text. | E | covered (`loading-states.spec.ts`) |
| L-02 | The sidebar shows shimmer rows while projects load. | E | covered |
| L-03 | A project page shows a shimmer shaped like its header, tabs and board, and the breadcrumb shows a shimmer bar for the project name. | E | covered |
| L-04 | The task preview shows its own shimmer (board or list shape) after the project loads. | E | covered |
| L-05 | Project settings show a form-shaped shimmer. | E | covered |
| L-06 | A saving button shimmers instead of spinning and is marked busy. | E | covered |
| L-07 | With reduced motion the shimmer stands still. | E | covered |
| L-08 | Loading placeholders pass axe in light and dark. | A | covered |
| L-09 | Before the app starts (prebuilt page), a deep link shows a neutral page shimmer, never the projects page. | E | covered |
| L-10 | `?latency=` and `?failRate=` are parsed safely (clamped, bad values ignored), delay every call, and fail without running the call. | U | covered (`simulate.test.ts`) |

### M1 step 4: List view and task drawer (done)

Delivers LLD-frontend 4.3 and 4.5: a table grouped by status, sorting, inline edits, and a drawer with autosave, labels, subtasks and history. Introduces component tests (Testing Library, `src/test/render-with-app.tsx`). The L-11 and L-12 rows belong to the cross-cutting loading scenarios.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S4-01 | The list shows tasks grouped by status in board order, with key, title, labels, subtask progress, status, priority, due date and updated time. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-02 | Group headers show the count; groups collapse and the collapsed state is in the URL. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-03 | Clicking the Priority, Due date or Updated header sorts and writes `sort`/`dir` to the URL; a deep link restores it (also `sort=created`, which has no column: corrected 2026-10-19, LLD 4.3 lists no Created column). | E | covered (`list-state.test.ts`, `step4-list-drawer.spec.ts`) |
| S4-04 | Undated tasks sort last; ties keep board order. | U | covered (`local-task-query.test.ts`) |
| S4-05 | Inline status change moves the task to its new group at once; completion date follows the rule. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-06 | Inline priority and due date changes save at once and survive a reload. | E | covered (`task-row.test.tsx`, `step4-list-drawer.spec.ts`) |
| S4-07 | A failed inline change rolls back and shows an error notification; an older save finishing never disturbs a newer edit. | C | covered (`task-row.test.tsx`, `task-details.test.tsx`) |
| S4-08 | The task title is a real link (`?task=KEY-n`); Ctrl/Cmd+click opens the task in a new tab. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-09 | Opening a task by link on first load shows the drawer; back closes it; the URL updates. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-10 | An unknown or deleted task key in the URL shows a "not found" message in the drawer. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-11 | The title edits in place and saves on Enter or blur; empty titles are refused. | E | covered (`task-details.test.tsx`, `step4-list-drawer.spec.ts`) |
| S4-12 | The description saves 800 ms after typing stops and on blur or close; "Saving…" then "Saved" is announced. | C | covered (`task-details.test.tsx`, `step4-list-drawer.spec.ts`) |
| S4-13 | A title save and a description save made back to back never conflict with each other (save queue). | C | covered (`text-save-queue.test.ts`) |
| S4-14 | A text edit that conflicts with a change from another tab shows "Updated elsewhere" with Reload and Keep my change; both work. | C, E | covered (`task-details.test.tsx`, `step4-list-drawer.spec.ts`) |
| S4-15 | Leaving or closing the tab with an unsaved or failed text save asks first. | C | covered (`task-details.test.tsx`) |
| S4-16 | Labels: pick existing ones, create one inline, remove one; duplicates by case are refused. A change stays on screen until the saved task replaces it, and a label ticked during a create is kept. | C, E | covered (`task-details.test.tsx`, `step4-list-drawer.spec.ts`) |
| S4-17 | Subtasks: add inline, check off (moves to Done), progress updates on the parent row and card. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-18 | History lists created, moved and changed entries, newest first, and loads when expanded. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-19 | Deleting a task asks for confirmation, closes the drawer, removes it from the list and shows a notification. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-20 | In an archived project every edit control is disabled and the archived notice shows. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-21 | Lists with many tasks load more as you scroll (a first page of 25, then pages of 50; M1.5 step 7) without duplicates or gaps. | U, E | covered (`step4-list-drawer.spec.ts`) |
| S4-22 | Keyboard only: reach a row, open it with Enter, edit fields, close with Escape, focus returns to the row. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-23 | On a phone the drawer fills the screen with safe-area padding; the list has no sideways scroll. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-24 | The list and the open drawer pass axe in both themes. | A | covered (`accessibility.spec.ts`) |
| S4-25 | Empty project: the list shows the "No tasks yet" state. | E | covered (`step4-list-drawer.spec.ts`) |
| S4-26 | Assignee: assign a task to yourself or unassign it from the list and the drawer (the demo has one user). | E | covered (`task-details.test.tsx`, `step4-list-drawer.spec.ts`) |
| S4-27 | Opening a row from the list keeps the list's sort and collapsed groups in the URL; closing the drawer returns to the same list. | E | covered (`list-state.test.ts`, `step4-list-drawer.spec.ts`) |
| S4-28 | From 1280 px the drawer sits beside the list and the list stays usable; below that it overlays the list. | E | covered (`step4-list-drawer.spec.ts`) |
| L-11 | The list view shows a shimmer shaped like its groups and rows while tasks load. | E | covered (`step4-list-drawer.spec.ts`) |
| L-12 | The drawer shows a shimmer shaped like its title, properties and description while the task loads. | E | covered (`step4-list-drawer.spec.ts`) |

### M1 step 5: Quick-add, filters, search and shortcuts (done)

Delivers LLD-frontend 4.6 (title-only quick-add), the basic filters and search (status, priority, label, due date, text; LLD 15 step 5), and the core shortcuts `c`, `/`, Enter and Escape (LLD 4.1; `j`/`k` and the `?` sheet are M1.5). Scenarios S5-15 to S5-17 and L-13 were added before building, from LLD 4.1 and DESIGN 6.2.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S5-01 | Quick-add at the top of a group creates a task in that status; Enter creates and keeps focus for the next one. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-02 | Escape cancels quick-add; an empty title creates nothing. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-03 | A second Enter while the first create is pending does not create a duplicate. | C | covered (`quick-add.test.tsx`) |
| S5-04 | `c` opens quick-add from anywhere in a project. | E | covered (`commands.test.tsx`, `step5-quick-add-filters.spec.ts`) |
| S5-05 | Quick-add takes focus only when asked for (its button, `c` or New task); nothing takes focus by itself when a page opens, so phones never pop up the keyboard unasked. | E | covered (`quick-add.test.tsx`, `step5-quick-add-filters.spec.ts`) |
| S5-06 | Filter by status, priority, label and due date; filters combine; the URL holds them. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-07 | A filtered deep link restores the same filters; invalid values in the URL are ignored. | U, E | covered (`list-state.test.ts`, `step5-quick-add-filters.spec.ts`) |
| S5-08 | Text search matches title and description, ignoring case. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-09 | `/` focuses search; Escape clears and leaves it. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-10 | Single-key shortcuts never fire while typing in an input, textarea or editable area. | E | covered (`commands.test.tsx`, `step5-quick-add-filters.spec.ts`) |
| S5-11 | Shortcuts can be turned off in settings and then do nothing (WCAG 2.1.4). | E | covered (`commands.test.tsx`, `step5-quick-add-filters.spec.ts`) |
| S5-12 | Filter changes replace the history entry; back does not step through every filter change. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-13 | "No tasks match" state with a way to clear filters. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-14 | Filter bar and quick-add pass axe in both themes. | A | covered (`accessibility.spec.ts`) |
| S5-15 | Inside a project the top bar has New task, which opens quick-add in the first group; outside a project it is not shown. | E | covered (`commands.test.tsx`, `step5-quick-add-filters.spec.ts`) |
| S5-16 | Group counts follow the filters, and a status filter shows only the chosen groups. | E | covered (`step5-quick-add-filters.spec.ts`) |
| S5-17 | On phones quick-add is a bar at the bottom of the screen, above the safe area. | E | covered (`step5-quick-add-filters.spec.ts`) |
| L-13 | Changing a filter keeps the current rows on screen until the new ones arrive (no flash of shimmer). | E | covered (`step5-quick-add-filters.spec.ts`) |

### M1 step 6: Board view and drag-and-drop (done)

Delivers LLD-frontend 4.4 and section 6. S6-17 to S6-25 were added before building, from LLD 4.4, 6.2, 6.3 and DESIGN 6.2 and 8; the board's first-load shimmer is L-03.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S6-01 | One column per status with name, count from the board query and first 30 cards. | E | covered (`step6-board.spec.ts`) |
| S6-02 | "Load more" in a column loads the next page without duplicates. | E | covered (`step6-board.spec.ts`) |
| S6-03 | Drag a card within a column and to another column with the mouse; the order survives a reload. | E | covered (`step6-board.spec.ts`) |
| S6-04 | Drag with touch (long press) on a phone-sized screen. | E | covered (`step6-board.spec.ts`) |
| S6-05 | Move a card with the keyboard only (pick up, arrow keys, drop, cancel with Escape); moves are announced. | E | covered (`step6-board.spec.ts`) |
| S6-06 | "Move to…" menu moves a card to another status without dragging. | E | covered (`step6-board.spec.ts`) |
| S6-07 | Placement maths: a drop between two cards produces the right status, after and before ids. | U | covered (`dnd.test.ts`) |
| S6-08 | A failed move rolls the card back and shows an error with Retry. | U, C | covered (`dnd.test.ts`, `task-board.test.tsx`) |
| S6-09 | Quick moves of the same card are applied in order (per-task queue). | U | covered (`dnd.test.ts`) |
| S6-10 | With filters on, reordering within a column is off (with a hint), moving between columns still works. | E | covered (`step6-board.spec.ts`) |
| S6-11 | A card is a single link with an accessible name such as "WEB-12, title, status In progress, priority High, due 3 Nov". | E | covered (`step6-board.spec.ts`) |
| S6-12 | Due chips: red when overdue, amber within 2 days, based on the viewer's local date. | U | covered (`dnd.test.ts`) |
| S6-13 | Phones show one column at a time with a column switcher. | E | covered (`step6-board.spec.ts`) |
| S6-14 | The board scrolls sideways inside itself only; the page never does. | E | covered (`step6-board.spec.ts`) |
| S6-15 | Moving into Done sets completion; moving out clears it. | E | covered (`step6-board.spec.ts`) |
| S6-16 | Board passes axe in both themes, including while a card is picked up. | A | covered (`step6-board.spec.ts`; the board itself also in `accessibility.spec.ts`) |
| S6-17 | "Move up" and "Move down" in the card menu reorder a card within its column. | E | covered (`step6-board.spec.ts`) |
| S6-18 | In the drawer, `s` opens the status menu (and does nothing with shortcuts turned off). | E | covered (`step6-board.spec.ts`) |
| S6-19 | Dropping a card where it already was sends no request; dropping into an empty column works. | U, E | covered (`dnd.test.ts`, `step6-board.spec.ts`) |
| S6-20 | Clicking a card or pressing Enter on it opens the task; Ctrl/Cmd+click opens it in a new tab. | E | covered (`drag-session.test.ts`, `step6-board.spec.ts`) |
| S6-21 | Each column has quick add; `c` and New task add to the first column on the board too. | E | covered (`step6-board.spec.ts`) |
| S6-22 | The filter bar applies to every column, and a status filter shows only the chosen columns. | E | covered (`step6-board.spec.ts`) |
| S6-23 | With reduced motion, cards move without animation. | E | covered (`step6-board.spec.ts`) |
| S6-24 | Moves are announced to screen readers ("Picked up WEB-12…", "Moved to In progress, position 1 of 2"). | C | covered (`dnd.test.ts`, `drag-session.test.ts`, `step6-board.spec.ts`) |
| S6-25 | Opening a project without a view shows the board on wider screens and the list on phones; the tabs mark which one. | E | covered (`routes.test.ts`, `step6-board.spec.ts`) |

### M1 step 7: Essentials pass (done, one owner check open)

Delivers LLD-frontend 15 step 7 with the M1 parts of sections 9 to 13. S7-11 to S7-15 were added before building, from sections 3.2, 9, 11 and 12. Moved on purpose: the offline banner and the reload after a new release (section 12) need a server and real deployments, so they belong to M2 and M3.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S7-01 | Every screen has one `h1`, ordered headings and the header, nav and main landmarks. | A, E | covered (`step7-essentials.spec.ts`) |
| S7-02 | Every screen and dialog passes axe in both themes (full sweep). | A | covered (`accessibility.spec.ts`: every screen, the empty, no-match, not-found and error states, phone layouts and every dialog and menu) |
| S7-03 | Every screen works at 320 px width and 200% text size. | E, M | covered (`step7-essentials.spec.ts`: 320 and 640 px, text at 200%, zoom never disabled) |
| S7-04 | Tablet (768 px) layout: overlay menu, board columns scroll, drawer overlays. | E | covered (`step7-essentials.spec.ts`) |
| S7-05 | Every screen shows its error state with "Try again" under `?failRate=1` (the switches exist since the shimmer change, see L-01). | E | covered (`step7-essentials.spec.ts`) |
| S7-06 | The demo build sends a content security policy that blocks inline scripts other than the theme script's hash. | E | covered (`csp.test.mjs`, `step7-essentials.spec.ts`) |
| S7-07 | Keyboard-only run through the golden path with shortcuts turned off. | E | covered (`step7-essentials.spec.ts`) |
| S7-08 | `web-design-guidelines` review: every finding fixed or recorded. | M | covered (manual: `docs/reviews/2026-10-20-web-interface-guidelines.md`) |
| S7-09 | Firefox and WebKit smoke run of the golden path. | E | covered (`golden-path.spec.ts` in Chromium, Firefox and WebKit) |
| S7-10 | Visual review of every screen in light and dark on a real phone. | M | gap: emulated phone review done in both themes (390 px, every screen and the menu); a check on a real phone needs the owner |
| S7-11 | Keyboard focus is never hidden under the sticky top bar. | E | covered (`step7-essentials.spec.ts`) |
| S7-12 | Every control shows a visible focus ring when reached with the keyboard. | E | covered (`step7-essentials.spec.ts`) |
| S7-13 | A screen that crashes shows a recovery message with Try again, not a blank page. | C | covered (`error-boundary.test.tsx`) |
| S7-14 | Counts use the right singular or plural form ("1 more label", "2 more labels"). | U | covered (`i18n.test.ts`) |
| S7-15 | `?seed=large` loads 5,000 tasks in memory only (never saved), and the list and board stay usable. | E | covered (`large-sample.test.ts`, `step7-essentials.spec.ts`) |
| S7-16 | Search text typed just before switching view (or opening a task) is applied, not lost. Added during the step after the golden-path test found it. | E | covered (`step7-essentials.spec.ts`) |

### M1 step 8: Demo gate (built; two owner checks open)

Delivers LLD-frontend 15 step 8 with DESIGN.md sections 12 and 13. The static site has the landing page at its root and the demo under `demo/`. S8-05 to S8-12 were added before building, from DESIGN.md 12 and 13 and HLD 528 (GitHub Pages serves a project site under `/<repository>/`).

| ID | Scenario | Level | Status |
|---|---|---|---|
| S8-01 | The landing page links to the demo; the demo works when hosted on a plain static host (GitHub Pages). | E, M | covered (`landing.spec.ts`; publishing on GitHub Pages itself: owner, docs/PUBLISHING.md) |
| S8-02 | Logo and favicon appear in both themes. | M | covered (manual: the mark reviewed at 16, 32, 64, 180 and 512 px on light and dark; `landing.spec.ts` checks it renders in both themes) |
| S8-03 | Landing page passes axe and has no sideways scroll on a phone. | A, E | covered (`landing.spec.ts`) |
| S8-04 | Feedback from 5 to 10 target users recorded; go, adjust or stop decided. | M | gap: the owner runs the sessions and records them in docs/demo-feedback.md |
| S8-05 | Built with a base path (a GitHub Pages project site such as `/plotstead/`), every page, script, style, icon and screenshot loads, the demo's refresh and deep links work, and unknown addresses show the site's 404 page. | E | covered (`landing.spec.ts`; every other end-to-end test also runs under `/plotstead/`, including refresh and deep links in `demo-routing.spec.ts`) |
| S8-06 | The hero (headline, one supporting sentence, "Try the demo") fits the first screen on a laptop (1280 x 720) and a phone (375 x 667). | E | covered (`landing.spec.ts`) |
| S8-07 | The landing page reads in full with JavaScript turned off, and its links work. | E | covered (`landing.spec.ts`) |
| S8-08 | The product screenshot is a real capture of the demo and follows the theme (light screenshot in light, dark in dark). | E | covered (`landing.spec.ts`; captured by `scripts/capture-screenshots.mts`) |
| S8-09 | Sharing a link shows a title, description and 1200 x 630 image; the image URL is absolute when the site address is set. | U, E | covered (`brand-assets.test.ts`, `landing.spec.ts`) |
| S8-10 | The demo links back to the landing page. | E | covered (`landing.spec.ts`) |
| S8-11 | The SVG favicon follows the browser's light or dark setting; the PNG icons and the share image are generated from the design tokens, and a test fails if they drift. | U, E | covered (`brand-assets.test.ts`, `landing.spec.ts`) |
| S8-12 | The base path and site address are build settings, validated in one place; an invalid value stops the build with a clear message. | U | covered (`site.test.ts`) |

### M1.5 step 1: Keyboard polish (done)

Optional polish after the Demo gate (PLAN.md M1.5), started before the testers' feedback because it improves what they will see. It adds the `?` shortcuts list (LLD-frontend 4.1) and answers the two findings recorded in the step 7 review (docs/reviews): slow keyboard movement through long lists, and no warning when leaving project settings with unsaved edits. Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S9-01 | `?` opens "Keyboard shortcuts", listing every shortcut by where it works; Escape closes it and focus returns to where it was. | E | covered (`m15-keyboard.spec.ts`; axe in `accessibility.spec.ts`) |
| S9-02 | The list also opens from the account menu and from Settings, so it is reachable without single-key shortcuts; with them turned off, `?` does nothing and the list says they are off. | E | covered (`m15-keyboard.spec.ts`) |
| S9-03 | `?`, `j` and `k` never act while typing in a field, like the other shortcuts. | U, E | covered (`commands.test.tsx`, `m15-keyboard.spec.ts`) |
| S9-04 | In the list, Down and Up on a task move focus to the next or previous task, across status groups (collapsed groups are skipped); at either end focus stays. | U, E | covered (`keyboard-nav.test.ts`, `m15-keyboard.spec.ts`) |
| S9-05 | On the board, Down and Up move within a column, Left and Right to the nearest card in the neighbouring column that has cards; while a card is picked up, the arrows move the card instead. | U, E | covered (`keyboard-nav.test.ts`, `m15-keyboard.spec.ts`) |
| S9-06 | `j` and `k` do the same as Down and Up, and with no task focused start at the first task; they do nothing when shortcuts are off. | E | covered (`keyboard-nav.test.ts`, `m15-keyboard.spec.ts`) |
| S9-07 | Leaving project settings with unsaved edits, by a link or by closing the tab, asks first; Stay keeps the edits, Leave goes; nothing is asked without edits or after saving. The browser's Back button is not intercepted (recorded). | C, E | covered (`leave-guard.test.tsx`, `m15-keyboard.spec.ts`; axe in `accessibility.spec.ts`) |

### M1.5 step 2: Command palette (done)

From LLD-frontend 4.1. Task search across all projects needs a server, so outside a project the palette opens tasks by key only. Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S10-01 | Ctrl+K (Cmd+K on a Mac) opens the command palette anywhere, even while typing in a field, and the top bar's search button opens it too; Escape closes it and focus returns. | E | covered (`m15-palette.spec.ts`) |
| S10-02 | Typing narrows the commands; Up and Down choose, Enter runs; it is a combobox with a listbox for screen readers and passes axe in both themes. | E, A | covered (`palette-match.test.ts`, `m15-palette.spec.ts`; axe in `accessibility.spec.ts`) |
| S10-03 | Go to: all projects, Settings and each project; inside a project, its board, list and settings. | E | covered (`m15-palette.spec.ts`) |
| S10-04 | Actions: New task where it is offered, New project on the projects page, the three themes, and the keyboard shortcuts list. | E | covered (`m15-palette.spec.ts`) |
| S10-05 | A task key such as MBW-3 opens that task from anywhere; inside a project, words find its tasks by title and description. | E | covered (`palette-match.test.ts`, `m15-palette.spec.ts`) |
| S10-06 | When nothing matches, it says so; Ctrl+K works with single-key shortcuts turned off. | E | covered (`m15-palette.spec.ts`) |

### M1.5 step 3: List grouping and columns (done)

From LLD-frontend 4.3. Grouping by assignee waits for the members work (M2.5). Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S11-01 | "Group by" offers status (the default), priority and none; the choice is in the address, so it survives a refresh and a shared link. | E | covered (`list-state.test.ts`, `m15-list.spec.ts`) |
| S11-02 | Grouped by priority, groups run from Urgent to No priority with counts that follow the filters and search; empty groups say so; groups collapse. | E | covered (`m15-list.spec.ts`) |
| S11-03 | Not grouped, one list holds every matching task, with its count and more loaded on scroll. | E | covered (`m15-list.spec.ts`) |
| S11-04 | Quick add in a priority group creates the task with that priority (in the first status); not grouped, in the first status. | E | covered (`m15-list.spec.ts`) |
| S11-05 | "Columns" shows or hides key, status, priority, assignee, due date and updated; the title always shows; the choice is kept per project in this browser. | U, E | covered (`list-columns.test.ts`, `m15-list.spec.ts`) |
| S11-06 | Counts by status or priority come from one request that follows the same filters as the list. | U | covered (`task-counts.test.ts`) |

### M1.5 step 4: Quick-add shortcuts (done)

From LLD-frontend 4.6: `parseQuickAdd` is a pure function; unknown tokens stay in the title. Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S12-01 | `!urgent`, `!high`, `!medium`, `!low` and `!1` to `!4` set the priority. | U | covered (`quick-add.test.ts`) |
| S12-02 | `^today`, `^tomorrow` and `^2026-11-03` set the due date; an impossible date stays in the title. | U | covered (`quick-add.test.ts`) |
| S12-03 | `#name` adds an existing label, ignoring case; an unknown `#word` stays in the title. | U | covered (`quick-add.test.ts`) |
| S12-04 | `@me` assigns the task to you. | U | covered (`quick-add.test.ts`) |
| S12-05 | While typing, a line under the field shows what the shortcuts will do; the created task has them, and its title is the text without them. | E | covered (`m15-quick-add.spec.ts`) |
| S12-06 | Text made only of shortcuts creates nothing and asks for a title. | U, E | covered (`quick-add.test.ts`, `m15-quick-add.spec.ts`) |

### M1.5 step 5: Markdown descriptions (done)

Required for v0.1 (LLD-frontend 4.5) and frontend only. Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S13-01 | The description has Write and Preview; Preview shows headings, emphasis, lists, task lists, links, quotes and code formatted. | C, E | covered (`markdown-text.test.tsx`, `m15-markdown.spec.ts`) |
| S13-02 | Raw HTML and scripts in a description show as text and never run; links open in a new tab with `rel="noopener noreferrer nofollow"`. | U | covered (`markdown-text.test.tsx`) |
| S13-03 | Switching between Write and Preview keeps autosave, the unsaved-text warning and conflict handling as they were. | C | covered (`task-details.test.tsx`) |
| S13-04 | An empty description previews as "Nothing to preview"; the preview passes axe in both themes. | E, A | covered (`task-details.test.tsx`, `m15-markdown.spec.ts`) |

### M1.5 step 6: Untranslated text warning (done)

From LLD-frontend 11 (a lint warning for interface text that skips `t()`). Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S14-01 | `npm run lint` warns, without failing, when interface text is written into a component (JSX text, or the `aria-label`, `placeholder`, `title`, `alt` and `label` attributes) instead of coming from `t()`. | U | covered (`text-lint.test.mjs`) |
| S14-02 | The code has none of these warnings today; the few characters allowed as they are (separators such as `/`) are listed in one place. | U | covered (`text-lint.test.mjs`) |

### M1.5 step 7: Performance at 5,000 tasks (done)

From LLD-frontend 10 (budgets: smooth scrolling with 5,000 tasks; full virtualisation only if measurements need it). Scenarios written before building. The timing tests run only with `npm run test:perf` (timing depends on the machine), not in `npx playwright test` or CI.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S15-01 | With `?seed=large`, the list, the board and the task drawer open within the budgets in docs/PERFORMANCE.md on a mid-range laptop profile (CPU slowed 4x). | E | covered (`performance.spec.ts`, `npm run test:perf`) |
| S15-02 | Scrolling the list through 1,000 rows and typing a search keep the main thread free: no task longer than the budget (long tasks counted while scrolling). | E | covered (`performance.spec.ts`, `npm run test:perf`; key presses and the swap to the results have their own budgets) |
| S15-03 | The measurements and the decision on virtualisation are recorded in docs/PERFORMANCE.md, with the command that repeats them. | M | covered (manual: docs/PERFORMANCE.md) |
| S15-04 | Found by S15-02: typing a search on a slow device keeps every character. A search update coming back late never undoes newer typing; a change from outside (Clear filters, Back) still resets the field. | C | covered (`search-field.test.tsx`) |

### M1.5 step 8: Design audit pass (done)

From LLD-frontend 15 (a `redesign-existing-projects` audit pass in M1.5). Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S16-01 | The app is audited against the `redesign-existing-projects` checklist; every finding is fixed or recorded with a reason in docs/reviews. | M | covered (manual: `docs/reviews/2026-10-22-design-audit.md`) |
| S16-02 | Every fix keeps all earlier scenarios passing, including axe in both themes and the phone layouts. | E, A | covered (`m15-design-audit.spec.ts`, `accessibility.spec.ts` and the full suite) |

### M1.5 step 9: Follow-ups from steps 7 and 8 (done)

From docs/reviews/2026-10-22-design-audit.md (the phone toolbar) and docs/PERFORMANCE.md (load the command palette when first opened). Scenarios written before building. Checklist: no new form, data or permission; phones, keyboard, screen readers and both themes are covered below.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S17-01 | On a phone (narrower than 768 px) the filter bar is one row: the search field and a Filters button that says how many filters are on. The button opens a sheet with Status, Priority, Labels and Due date, and in the list also Group by and Columns; choices apply at once and are kept in the address, as on wider screens; Clear filters is in the sheet when filters are on. | E | covered (`m15-follow-ups.spec.ts`) |
| S17-02 | The filter sheet closes with Escape or its close button and focus returns to the Filters button; it passes axe in light and dark; on wider screens the filter bar is unchanged. | E, A | covered (`m15-follow-ups.spec.ts`) |
| S17-03 | The command palette's code loads the first time it opens, not with the page; it opens with its search field focused, and every S10 scenario still passes. | E | covered (`m15-follow-ups.spec.ts`, `m15-palette.spec.ts`) |

### M2.5 step 1: Labels manager (frontend, ahead of M2; done)

From LLD-frontend 4.8 and LLD-backend 4.6. Built on the browser store first, like M1; the server implements the same repository methods in M2. Scenarios written before building. Checklist: no members or roles yet (one person, so no permission cases); concurrency is the version check; the empty state, errors, keyboard, phones and both themes are below.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S18-01 | Settings lists every label by name, with its colour and how many tasks use it; with no labels it says so and offers to add one. | E | covered (`m25-labels.spec.ts`) |
| S18-02 | A label is renamed in place: Enter or leaving the field saves, Escape restores the name. An empty name, or one another label has (ignoring case), is refused with a message and nothing changes. Tasks, the label picker and the filters show the new name. | E | covered (`m25-labels.spec.ts`) |
| S18-03 | A label's colour is changed from its swatch; tasks show the new colour. | E | covered (`m25-labels.spec.ts`) |
| S18-04 | Deleting a label asks first, naming the label and how many tasks use it. Confirming removes it from every task and from the filters; a task's history still shows its name. | E | covered (`m25-labels.spec.ts`; history keeps the name in `labels-manager.test.ts`) |
| S18-05 | A new label is added with a name and a colour; a name that exists (ignoring case) is refused. | E | covered (`m25-labels.spec.ts`) |
| S18-06 | The labels section works with the keyboard alone, passes axe in light and dark, and fits a phone without sideways scrolling. | E, A | covered (`m25-labels.spec.ts`) |
| S18-07 | The browser store: an edit based on an older version is refused (`version_conflict`); names stay unique ignoring case; deleting a label removes it from every task, deleted ones too; counts leave deleted tasks out. | U | covered (`labels-manager.test.ts`) |

### M2.5 step 2: Statuses editor (frontend, ahead of M2; done)

From LLD-frontend 4.7 and LLD-backend 4.5. Built on the browser store first. Scenarios written before building.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S19-01 | Project settings list the project's statuses in board order with their category; a status is renamed in place (Enter or leaving the field saves, Escape restores); an empty name or one the project already has is refused. | E | covered (`m25-statuses.spec.ts`) |
| S19-02 | A status's category (To do, In progress, Done) is changed from a menu; tasks in it become done or not done to match, and the list, board and progress counts follow. | E, U | covered (`m25-statuses.spec.ts`, `statuses-editor.test.ts`) |
| S19-03 | Statuses are reordered by dragging their handle, or with Move up and Move down (keyboard and screen readers); the board's columns and the list's groups follow the new order. | E | covered (`m25-statuses.spec.ts`, `status-order.test.ts`) |
| S19-04 | A status is added at the end; the project can have at most 20. | E | covered (`m25-statuses.spec.ts`) |
| S19-05 | Deleting a status asks which status its tasks move to, naming how many; confirming moves them (keeping their order, deleted tasks included) and records "moved because the status was deleted" in each task's history. The last status cannot be deleted. | E, U | covered (`m25-statuses.spec.ts`, `statuses-editor.test.ts`) |
| S19-06 | Archived projects show the statuses read-only. | E | covered (`m25-statuses.spec.ts`) |
| S19-07 | The statuses section works with the keyboard alone, passes axe in light and dark, and fits a phone. | E, A | covered (`m25-statuses.spec.ts`) |
| S19-08 | The browser store: rename and category edits check the version; names stay unique within a project; reorder and delete keep every task in a status that exists. | U | covered (`statuses-editor.test.ts`) |

### QA round 1: fixes from the tester's audit (done)

From the tester's QA, UI and UX audit of 22 Oct 2026 (answered item by item in docs/reviews/2026-10-22-qa-ux-audit.md). Scenarios written before building. Checklist: these are fixes to existing screens; each keeps keyboard, phone and both-theme behaviour, checked by the existing suites.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S20-01 | A click made right after closing a dialog, sheet, menu or popover reaches the page; the first click is never lost while the closing animation runs (B1). | E | covered (`qa-round1.spec.ts`) |
| S20-02 | New project with an empty name says "Enter a project name." on the field and keeps the dialog open (B6). | E | covered (`qa-round1.spec.ts`) |
| S20-03 | Form dialogs open near the top of the window and grow downwards, so an error never makes them jump; the key error spans the full width under the name and key (B7). | E | covered (`qa-round1.spec.ts`) |
| S20-04 | In quick add, Shift+Enter creates the task and opens it in the drawer; Enter still creates and stays for the next one (B5). | E | covered (`qa-round1.spec.ts`) |
| S20-05 | Deleting a task shows "Task deleted" with Undo; Undo brings the task and its subtasks back where they were, and its history says it was restored (B9). | E, U | covered (`qa-round1.spec.ts`, `restore-task.test.ts`) |
| S20-06 | The browser tab names the page: a project and its view, the open task, Settings and the project list (B10). | E | covered (`qa-round1.spec.ts`) |
| S20-07 | A filter with one choice shows it ("Priority: High"); with more, the first and "+N" (B11). | E | covered (`qa-round1.spec.ts`) |
| S20-08 | The task drawer's due date reads like dates elsewhere ("24 Oct 2026") or "Add a due date", and becomes the date field when used (B12). | E | covered (`qa-round1.spec.ts`) |
| S20-09 | Project settings show "Unsaved changes" beside Save while there are edits; Save with nothing changed says "No changes to save." instead of saving. The button stays enabled (DESIGN.md 9: buttons are disabled only once a request starts) (B13). | E | covered (`qa-round1.spec.ts`) |
| S20-10 | The project key's help text uses the project's own key (B14). | E | covered (`qa-round1.spec.ts`) |
| S20-11 | A board card's title that is cut off shows in full on hover (B15). | E | covered (`qa-round1.spec.ts`) |
| S20-12 | A board card's menu also has Open, Copy link and Delete task (with the usual confirmation) (B16). | E | covered (`qa-round1.spec.ts`) |
| S20-13 | Priority icons are 16 px and in the text colour, so Low and Medium are easy to see (V5). | E | covered (`qa-round1.spec.ts`) |
| S20-14 | Board columns share the width (at least 280 px each) instead of leaving empty space, and the board's sideways scrollbar sits at the bottom of the window, not under the cards (B4, V6). | E | covered (`qa-round1.spec.ts`) |
| S20-15 | An empty board column says "No tasks" at the top, under its header (V7). | E | covered (`qa-round1.spec.ts`) |

### M2 step 2: Database foundation (done)

From LLD-backend 3 and 14 (sequence step 2). Built ahead of sign-in: user columns are plain text ids until the auth decision. Scenarios written before building. Integration tests (`*.int.test.ts`) run with `npm run test:int` against Postgres (`TEST_DATABASE_URL`, or `npm run db:up`); each run makes its own database and drops it. Checklist: no UI in this step; failure paths (bad settings, a failing migration) and concurrency (two runners) are below.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S21-01 | Migrations apply to an empty database in order, each is recorded once, and running them again changes nothing. | I | covered (`migrate.int.test.ts`) |
| S21-02 | A migration that fails changes nothing (its transaction rolls back), stops the run, and the migrations before it stay applied. | I | covered (`migrate.int.test.ts`) |
| S21-03 | Two runners started together apply every migration exactly once (the advisory lock). | I | covered (`migrate.int.test.ts`) |
| S21-04 | The schema refuses what the design forbids: a task pointing at another project's status; a task number used twice in a project; a project key, status name or label name used twice in a workspace (labels ignoring case); a priority outside 0 to 4; a project key that is not 2 to 10 capitals and digits. | I | covered (`schema.int.test.ts`) |
| S21-05 | The same names are allowed in another workspace, and nothing a workspace holds is visible through another's id. | I | covered (`schema.int.test.ts`) |
| S21-06 | Deleting a project removes its statuses, tasks, task labels and activity; deleting a label removes its task labels; a status that still has tasks, deleted ones included, cannot be deleted. | I | covered (`schema.int.test.ts`) |
| S21-07 | A workspace transaction sets `app.workspace_id` for that transaction only, rolls back everything on an error, and a connection reused afterwards has no workspace set. | I | covered (`schema.int.test.ts`) |
| S21-08 | Database settings are read and checked in one place: a missing or malformed address, a pool size outside 1 to 100 or a pooled address without a direct migration address is refused with one message listing every problem. | U | covered (`database.test.ts`) |

### M2 steps 4 and 6 (part): Projects, statuses and labels on Postgres (done)

From LLD-backend 4.3, 4.5, 4.6 and 14. Built ahead of sign-in. Scenarios written before building. One conformance suite runs against both the browser store and the Postgres services, so the demo never promises what the server will not do. Checklist: errors and limits are in the shared suite; concurrency and tasks-dependent rules are below.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S22-01 | The project, status and label behaviours (create, key suggestion, colours, lists, archive, version checks, unique names, the 20-status limit, reorder, delete and move, label rename and delete) pass identically on the browser store and on Postgres. | U, I | covered (`catalog.conformance.test.ts`, `catalog.conformance.int.test.ts`) |
| S22-02 | Deleting a status on Postgres moves its tasks, deleted ones too, to the end of the chosen status in their order, completes or reopens them by the target's category, records "moved because the status was deleted" for live tasks only, and leaves deleted tasks' updated time alone. | I | covered (`catalog.int.test.ts`) |
| S22-03 | Changing a status's category sets or clears completion on its tasks; a task already completed keeps its time when the status stays done. | I | covered (`catalog.int.test.ts`) |
| S22-04 | Deleting a status with more than 1,000 live tasks is refused and nothing moves. | I | covered (`catalog.int.test.ts`) |
| S22-05 | Creating many statuses at once never passes the 20 limit and gives every one its own position. | I | covered (`catalog.int.test.ts`) |
| S22-06 | Several projects created at once with the same name each get a different key (a lost race on a suggested key is retried); two asking for the same chosen key give exactly one `key_taken`. | I | covered (`catalog.int.test.ts`) |
| S22-07 | One workspace's projects, statuses and labels are invisible to another's, by id and by key. | I | covered (`catalog.int.test.ts`) |

### M2 steps 5 and 6 (part): Tasks on Postgres (done)

From LLD-backend 4.4, 4.7 and 14. Built ahead of sign-in. Scenarios written before building. The task behaviours are the browser store's own tests, moved into the shared conformance suite, so both implementations must pass them. Checklist: archived projects, version conflicts, atomic rejections and unknown ids are in the shared suite; concurrency is below.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S23-01 | The task behaviours (create, numbering, subtasks, update with text versions and history, move and completion, delete and undo, filters, sorting, pages, counts, the board and project counts) pass identically on the browser store and on Postgres. | U, I | covered (`tasks.conformance.test.ts`, `tasks.conformance.int.test.ts`) |
| S23-02 | Moving tasks into one column at once gives every task its own position, and tasks moved in opposite directions between two columns never deadlock. | I | covered (`tasks.int.test.ts`) |
| S23-03 | Creating many tasks at once in one project gives every task its own number, without gaps. | I | covered (`tasks.int.test.ts`) |
| S23-04 | A column whose neighbours share a position key is renumbered when a task is placed between them, so the order holds. | I | covered (`tasks.int.test.ts`) |
| S23-05 | Two edits of the same task at once both apply or one is refused: a title edit based on a stale text version is never merged in silently. | I | covered (`tasks.int.test.ts`) |
| S23-06 | One workspace never sees or changes another's tasks, by id, key or list. | I | covered (`tasks.int.test.ts`) |

### M2 step 6: The HTTP API (done)

From LLD-backend 1.2, 5.3, 6 and 14. Built ahead of sign-in: a single-user stand-in decides who is calling, and sign-in will replace only that. The handler works on standard `Request` and `Response`, so these tests call it directly against Postgres. Scenarios written after the first code, the one slip against the rule (noted in the pull request). Checklist: errors, malformed input, size, sites, health and ids are below; rate limits wait for sign-in.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S24-01 | Through the HTTP repository, the API and Postgres together, the same project, status, label and task behaviours pass as on the browser store (the two conformance suites). | I | covered (`http-repositories.conformance.int.test.ts`) |
| S24-02 | A failure comes as `application/problem+json` with the status and code of the error model, the request id, and field errors for invalid input; an unexpected failure says nothing about its cause and is reported to the host. | I | covered (`api.int.test.ts`) |
| S24-03 | A request that changes something with an Origin from another site is refused; the same site, and requests with no Origin (tools), are accepted; `x-forwarded-host` counts only when the proxy is trusted. | I | covered (`api.int.test.ts`) |
| S24-04 | A body that is not JSON is `bad_request`, one over 1 MB is `payload_too_large`, an unknown path or method is `not_found`. | I | covered (`api.int.test.ts`) |
| S24-05 | A paging number or cursor that cannot be read, and an unknown `by` for counts, are `bad_request`. | I | covered (`api.int.test.ts`) |
| S24-06 | `/healthz`, `/readyz` and `/version` answer without a caller; `/readyz` fails with a plain error when the database does not answer. | I | covered (`api.int.test.ts`) |
| S24-07 | A task filter written to a query string and read back is the same filter, for every field. | U | covered (`task-query.test.ts`) |
| S24-08 | The single-user stand-in makes exactly one workspace, even when the first requests arrive together, and uses the demo's user id. | I | covered (`api.int.test.ts`) |
| S24-09 | Every response carries a request id (a valid one sent in is kept), `Cache-Control: no-store` and the API stability header. | I | covered (`api.int.test.ts`) |

### M2 step 7: The app on the server

From LLD-frontend 2 and 3.2. The same screens as the demo, with the HTTP repository for the data. Scenarios written before building. These run only with `npm run test:server`, which builds the app and starts it on a fresh database (it needs Postgres); they are not part of `npx playwright test`. Checklist: first load and failure, persistence, a second browser, edit and Undo.

| ID | Scenario | Level |
|---|---|---|
| S25-01 | The app opens at `/app`, asks the server who is using it, shows the workspace and the person's name from the server, and none of the demo's notes or reset control. | E | covered |
| S25-02 | A project and a task made in the app are kept: after a reload, in the API's own answers, and for a second browser with nothing stored. | E | covered |
| S25-03 | Renaming, deleting and Undo work on the server and survive a reload. | E | covered |
| S25-04 | When the server does not answer who is using the app, the app says so with a Try again, not a blank page. | U | covered |

### M2 step 8: Rate limits

From LLD-backend 5.4. In-process token buckets per person for reads and for changes; settings `RATE_LIMIT_READ_PER_MIN` and `RATE_LIMIT_WRITE_PER_MIN` (0 turns a limit off). Scenarios written before building.

| ID | Scenario | Level |
|---|---|---|
| S26-01 | A bucket lets the limit through, then refuses with the seconds to wait; waiting refills it; keys are separate; the limiter forgets idle keys and never holds more than its maximum. | U | covered |
| S26-02 | The API answers 429 `rate_limited` with a `Retry-After` header once a person has used up their changes, while reads still pass; the health check is never limited. | K | covered |
| S26-03 | Rate limit settings default to 600 reads and 120 changes a minute, read from the environment, and reject bad values. | U | covered |

### M2 step 9: Maintenance runner and CLI

From LLD-backend 8 and 12. A runner takes one advisory lock per tick, so only one replica works; it purges tasks deleted long ago, prunes old activity when asked to, and re-keys columns whose positions grew long. `npm run cli -- maintenance:run [--task <name>]` does the same once, for cron. The `sessions` task comes with sign-in. Scenarios written before building.

| ID | Scenario | Level |
|---|---|---|
| S27-01 | Maintenance settings default to on, every 15 minutes, 30 days for deleted tasks and keeping all activity; they are read from the environment and bad values are all reported together. | U | covered (`maintenance.test.ts`) |
| S27-02 | Purging removes tasks (and their subtasks, labels and history) deleted longer ago than the retention, in batches, and keeps newer deleted tasks and every live task, in every workspace. | I | covered (`maintenance.int.test.ts`) |
| S27-03 | With activity retention at 0 nothing is pruned; with a number of days, only older history goes and newer stays. | I | covered (`maintenance.int.test.ts`) |
| S27-04 | A column with a long position key is re-keyed in the same order with short keys; a column with short keys, and a deleted task's key, are left alone. | I | covered (`maintenance.int.test.ts`) |
| S27-05 | While one runner holds the lock, another run does nothing and says it skipped; once the lock is released the next run does the work. | I | covered (`maintenance.int.test.ts`) |
| S27-06 | A run can be limited to one task; the time budget stops a run between batches and the next run continues. | I | covered (`maintenance.int.test.ts`) |
| S27-07 | The timer runs at its interval, never starts a run while one is going, keeps going after a failed run, logs a summary line, and stops when told. | U | covered (`timer.test.ts`) |
| S27-08 | `maintenance:run` runs once and prints what each task did; `--task` limits it; an unknown task, a missing task name, an unknown command and a missing `DATABASE_URL` exit with a message and a non-zero code; the real script starts under plain Node. | U | covered (`cli.test.ts`) |

### M2 step 10: OpenAPI document

From LLD-backend 6.4. The API is described as OpenAPI 3.1 from the route table and the schemas the services validate with; a committed copy in `docs/api/openapi.json` is checked against what the code produces, and `npm run openapi` updates it.

| ID | Scenario | Level |
|---|---|---|
| S28-01 | Every route has a description and every description has a route; each route appears once, under its path with `{name}` parameters. | U | covered (`api-docs.test.ts`) |
| S28-02 | Operation ids are unique; path parameters are declared; a route with a body declares it and one without does not; a task filter is described as query parameters with the project required. | U | covered (`api-docs.test.ts`) |
| S28-03 | Each operation uses the status its handler returns, every `$ref` points at something defined, errors are described everywhere and the rate limit on every route that has one. | U | covered (`api-docs.test.ts`) |
| S28-04 | Limits in the document come from the schemas: the title length and the strict body of a create-task request. | U | covered (`api-docs.test.ts`) |
| S28-05 | The committed `docs/api/openapi.json` equals the generated document. | U | covered (`api-docs.test.ts`) |
| S28-06 | `GET /api/v1/openapi.json` answers without a caller, with the running version. | U | covered (`api-docs.test.ts`) |

### M3 step 1: Export and import

From LLD-backend 4.8 and R16. A workspace is written as one versioned JSON document from a consistent snapshot, streamed, and loaded into an empty workspace all or nothing; the API, the command line and settings offer it.

| ID | Scenario | Level |
|---|---|---|
| S29-01 | The export has `schemaVersion`, the time, the app version, the workspace and every section (projects, statuses, labels, tasks with subtasks and deleted ones, task labels, history) without workspace ids; dates stay as written; small batches give the same document. | I | covered (`export.int.test.ts`) |
| S29-02 | A task created while an export is being read is not in it; an export stopped early gives its connection back. | I | covered (`export.int.test.ts`) |
| S29-03 | An export loads into an empty workspace and exporting that gives the same data, in one batch or many; numbering continues after the imported tasks. | I | covered (`export.int.test.ts`) |
| S29-04 | Import into a workspace with projects or labels is refused and changes nothing. | I | covered (`export.int.test.ts`) |
| S29-05 | One bad row rolls the whole import back; a file that is not an export, or has a section that is not a list, is refused. | I | covered (`export.int.test.ts`) |
| S29-06 | An export from a newer version is refused with a message to upgrade; older ones go through each upgrade in turn, and a missing upgrade is refused. | U, I | covered (`import.test.ts`, `export.int.test.ts`) |
| S29-07 | `GET /api/v1/export` downloads the document as an attachment, at most once a minute per workspace (`RATE_LIMIT_EXPORT_PER_MIN`). | I | covered (`export.int.test.ts`) |
| S29-08 | `workspace:export --file` and `workspace:import --file` work on the only workspace or the one named by id or slug; several workspaces, an unknown one, a missing or unreadable file and a failed import end with a message and a non-zero code. | U | covered (`cli.test.ts`) |
| S29-09 | Settings link to the export on the server (the demo's own export: S45-03). | C | covered (`settings-screen.test.tsx`) |
| S29-10 | On the server, Download export in settings saves an `plotstead-export-<date>.json` file holding the export. | E | covered (`server-app.spec.ts`) |

### M3 step 2: Container image and compose

From LLD-backend 10.1 and HLD 7. One image (Next.js standalone, non-root, read-only root file system) that applies migrations at start and then serves; `docker/docker-compose.yml` runs it with Postgres and, with a profile, Caddy for HTTPS. CI builds the image and starts it against Postgres on every pull request; a version tag publishes it.

| ID | Scenario | Level |
|---|---|---|
| S30-01 | Server settings default to no proxy and migrations at start; true and false are read, and every bad value is listed together. | U | covered (`server.test.ts`) |
| S30-02 | The start applies new migrations (and says so, or that the database is up to date) before handing over to the server; `MIGRATE_ON_BOOT=false` leaves them alone. | I | covered (`start-script.int.test.ts`) |
| S30-03 | A missing `DATABASE_URL`, a bad setting or an unreachable database stops the start with one plain message and exit code 1. | I | covered (`start-script.int.test.ts`) |

### M2 step 11: Addresses without #

From LLD-frontend 2. On the server every screen is a path under `/app`, the server answers each with the app, and old `/app#/…` links become paths; the demo keeps `#`, which any static host serves.

| ID | Scenario | Level |
|---|---|---|
| S31-01 | Paths under `/app` give every screen and its query; an unknown path, or one outside `/app`, is not found; hrefs parse back to the same screen. | U | covered (`path-navigation.test.ts`) |
| S31-02 | An old address with `#/` becomes the same address without it; other hashes are left alone. | U | covered (`path-navigation.test.ts`) |
| S31-03 | `/` opens `/app`; creating a project and switching views change the path; reload and Back work; `/app#/settings` lands on `/app/settings`; a deep link opens its screen. | E | covered (`server-app.spec.ts`) |

### M2 step 12: Query plans

From LLD-backend 4 and the M2 exit. One small workspace among 20,000 tasks of others: every read the services send for the list, the board, the counts, a task and its history is explained, and none reads the task, activity or task label table in full. Migration 0003 adds the indexes the maintenance runner needs.

| ID | Scenario | Level |
|---|---|---|
| S32-01 | Listing (every sort, priority and due filters, a later page), the board, counts by status and priority, a task by key and its history use indexes, not full scans of the big tables. | I | covered (`query-plans.int.test.ts`) |
| S32-02 | Purging deleted tasks and pruning history find the old rows through their own indexes, and still find them. | I | covered (`query-plans.int.test.ts`) |

### M2 step 3: Sign-in

From HLD 9, LLD-backend 4.2, 5.1, 5.4 and ADR 0009 (decided: the in-house design). One owner per instance until members exist (M2.5). Scenarios written before building. Checklist: wrong and missing input, limits, expiry, two setups at once and the upgrade from an instance without sign-in are below.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S58-01 | A password is stored as a scrypt hash that names its own cost, with a new salt each time; the right password matches, any other does not, and an unreadable hash matches nothing. | U | covered (`password.test.ts`) |
| S58-02 | The session cookie is HttpOnly, SameSite=Lax, for the whole site, kept 30 days, and Secure on HTTPS (also behind a trusted proxy that says so); clearing it expires it; reading finds it among other cookies. | U | covered (`cookies.test.ts`) |
| S58-03 | A fresh instance says it needs setup and a setup token; at start a token is made once, only its hash is kept, and it is printed with the setup address; a second start prints nothing; `SETUP_TOKEN` is used instead when set. | I | covered (`auth.int.test.ts`, `server.test.ts`) |
| S58-04 | Setup with a wrong token is refused (`invalid_setup_token`) and missing or short fields are `validation_failed`; with the right one it makes the owner, names the workspace (keeping one made before sign-in, with its tasks), signs the owner in and forgets the token; afterwards setup answers `setup_completed`; of two setups at once exactly one succeeds. | I | covered (`auth.int.test.ts`, `auth.test.ts`) |
| S58-05 | Signing in with the right email (in any case) and password sets the session cookie; a wrong password and an unknown email get the same `invalid_credentials`; without a session every route but health, version, the API document, setup and sign-in is `unauthenticated`; `/me` names the person, their email, the workspace and their role. | I | covered (`auth.int.test.ts`) |
| S58-06 | Only a hash of the session token is stored; a session ends after 30 days unused, and using it more than a day after the last use moves the end; signing out ends it and clears the cookie; changing the password needs the current one and ends the person's other sessions; maintenance removes ended sessions. | I | covered (`auth.int.test.ts`) |
| S58-07 | Sign-in and setup allow 10 tries per address and email in 10 minutes and 50 per address, then answer `rate_limited` with Retry-After. | I | covered (`auth.int.test.ts`) |
| S58-08 | `npm run cli -- setup:token --rotate` prints a new setup token and the old one stops working; after setup it says there is nothing to set up. | I | covered (`auth.int.test.ts`, `cli.test.ts`) |
| S58-09 | On the server, `/app` on a fresh instance shows setup (token, your name, email, password, workspace name) and then the app; Sign out in the account menu leads to sign-in, a wrong password says so, and signing in returns to the app; both screens have no WCAG 2.1 AA violations in either theme. | E | covered (`server-app.spec.ts`) |
| S58-10 | Settings on the server has Your account, where the password is changed (the current one is checked, the new one confirmed); the demo has no such section. | E | covered (`server-app.spec.ts`, `account-demo.spec.ts`) |
| S58-11 | The README, the install guides and the website describe signing in and the setup token instead of warning that there is no sign-in, and `SETUP_TOKEN` is in the settings tables. | U | covered (`install-docs.test.mjs`, `website.spec.ts`) |

### M2.5: Members and invites

From HLD 9, LLD-backend 4.1 and 4.9, LLD-frontend 4.8 and ADR 0022. The v0.1 exit: two people on one instance share a project, assign tasks to each other and discuss them in comments. Scenarios written before building. Checklist: wrong, used, expired and revoked links, two accepts at once, the owner's protection, removed members' sessions and assignments, every route's permission and the demo are below.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S61-01 | One permission table decides every action: the owner may do everything; an admin everything but owner-only acts; a member reads everything and works on tasks, labels and comments (their own comments only) but does not manage projects, statuses, members or exports; a guest nothing. | U | covered (`permissions.test.ts`) |
| S61-02 | An owner or admin makes an invite link for the admin or member role; only the token's hash is kept, the link works for `INVITE_TTL_HOURS` (default 168), pending links are listed with their role, maker and end but never the token, and a link can be revoked; a member cannot make, list or revoke links. | I | covered (`team.int.test.ts`, `server.test.ts`) |
| S61-03 | Anyone with a link may ask what it is for (the workspace's name and the role); an unknown, expired, revoked or used link always gets the same `invite_invalid`; asking and joining are limited per address. | I | covered (`team.int.test.ts`) |
| S61-04 | Joining with a name, email and password makes the person, adds them with the link's role, signs them in and uses the link up; using it again is `invite_invalid`; an email already in use is `email_taken`; of two joins at once exactly one succeeds. | I | covered (`team.int.test.ts`) |
| S61-05 | Everyone sees the members with their name, email, role and when they joined; an owner or admin moves others between admin and member and removes them; the owner cannot be demoted or removed (`last_owner`); a removed member's sessions stop working and their tasks become unassigned, while their tasks and comments stay. | I | covered (`team.int.test.ts`) |
| S61-06 | The API enforces the table: a member's attempts to create, edit or archive projects, change statuses, export or manage members are `forbidden`, while tasks, labels and comments work; an admin may delete others' comments, a member only their own. | I | covered (`team.int.test.ts`, `route-permissions.test.ts`) |
| S61-07 | A task can be assigned to any member of the workspace and to nobody else (`validation_failed`); the browser store, with one person, lists that person as its only member. | U, I | covered (`team.int.test.ts`, `members.test.ts`) |
| S61-08 | On the server, the owner makes an invite link in Settings, Members; in another browser the link shows the workspace and joins as a member; the owner sees them listed, assigns them a task, and they find it among their own tasks and comment on it, their name showing on the comment. | E | covered (`server-app.spec.ts`) |
| S61-09 | A member sees no New project, project settings, export or member management; the owner changes a member's role and removes them, and revokes a link; a used link's page says to ask for a new one; Members and the join page have no WCAG 2.1 AA violations in either theme. | E | covered (`server-app.spec.ts`) |
| S61-10 | The demo has no Members section, and its assignee picker offers you and Unassigned. | E | covered (`account-demo.spec.ts`) |

### M3 step 3: Migration lint

From HLD 7 and LLD-backend 3.5. Migrations run at start on people's own servers and only move forward, so a statement that removes or rewrites data, or breaks the running version, fails `npm run lint:migrations` (part of `npm run check` and CI) unless the file says why it is safe.

| ID | Scenario | Level |
|---|---|---|
| S33-01 | Drops, renames, column type changes, new required columns, truncates, deletes and bulk updates are flagged with a message saying how to mark them reviewed; additions and words in comments pass; a review note needs a reason. | U | covered (`lint-migrations.test.mjs`) |
| S33-02 | Migration files are named `NNNN_words.sql` and numbered from 0001 without gaps or repeats. | U | covered (`lint-migrations.test.mjs`) |
| S33-03 | The project's own migrations pass. | U | covered (`lint-migrations.test.mjs`) |

### M2.5 step 3: Comments

From LLD-backend 4.10 and LLD-frontend 4.5. Comments on a task, oldest first, with the same rules on the browser store, the Postgres services and the HTTP API (one conformance suite). Built ahead of members and sign-in: the author is the person using the app, shown as "You"; others show as "Someone" until members exist.

| ID | Scenario | Level |
|---|---|---|
| S34-01 | Comments are added oldest first, by the person, with the text trimmed, and page without gaps. | K | covered (`comments.conformance.ts`) |
| S34-02 | An empty or too long comment, one on a missing or deleted task, and any new comment or edit in an archived project are refused. | K | covered (`comments.conformance.ts`) |
| S34-03 | Editing a comment changes its text and marks it edited; an empty edit is refused. | K | covered (`comments.conformance.ts`) |
| S34-04 | Deleting a comment leaves a marker without its text; a deleted or unknown comment cannot be changed or deleted again. | K | covered (`comments.conformance.ts`) |
| S34-05 | Another person cannot edit or delete a comment; a comment in another workspace is not found. | I | covered (`comments.int.test.ts`) |
| S34-06 | Comments are purged with a task deleted long ago, and are part of the export (S29-01, S29-03) and the query-plan check (S32-01). | I | covered (`comments.int.test.ts`) |
| S34-07 | In the drawer: the composer sends with its button or Ctrl+Enter and clears; Edit focuses the text and saving marks it edited; Delete asks first and leaves "Comment deleted"; a failed send keeps the text and says so. | C | covered (`comments-section.test.tsx`) |
| S34-08 | In an archived project comments show without the composer or the actions. | C | covered (`comments-section.test.tsx`) |
| S34-09 | In the demo a comment written in the drawer, with markdown, is kept across a reload. | E | covered (`comments.spec.ts`) |

### Fix: a lost database connection

Found by CI: when Postgres ended an idle pooled connection (a restart, an administrator, a dropped test database), the driver's error had no listener and ended the Node process.

| ID | Scenario | Level |
|---|---|---|
| S35-01 | A pooled connection ended by the server while idle is reported and replaced, and the pool keeps answering. | I | covered (`pool.int.test.ts`) |

### M2.5 step 4: Accessibility of the new screens

From LLD-frontend 9 and the M2.5 audit. The axe sweep (S1-19, S2-23, S3-19, S4-24, S7-02) covers the demo's screens; these add what came after it.

| ID | Scenario | Level |
|---|---|---|
| S36-01 | The drawer with comments, and a comment being edited, have no WCAG 2.1 AA violations in either theme. | E | covered (`comments.spec.ts`) |
| S36-02 | The app on the server (projects, and settings with Your data) has no WCAG 2.1 AA violations. | E | covered (`server-app.spec.ts`) |

### M3 step 4: Release checks with Compose

From the M3 exit and section 5's M3 row. `scripts/release-check.mts` runs the shipped `docker/docker-compose.yml` in a throwaway project, as a stranger would, and CI runs it on every pull request.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S37-01 | With only `POSTGRES_PASSWORD` in `docker/.env`, `docker compose up` starts the database and the app, applies the migrations and answers `/api/v1/readyz` and `/app`; the app's port is open to this computer only. | R | covered (`release-check.mts`) |
| S37-02 | Settings written in `docker/.env` reach the app, not only the six the compose file names. | R | covered (`release-check.mts`) |
| S37-03 | Projects and tasks created through the API are still there after the stack is stopped and started, and after the app is recreated from the image being released; with `RELEASE_CHECK_FROM_IMAGE` (a published release) the data is created on that image first, so this is a real upgrade. | R | covered (`release-check.mts`) |
| S37-04 | A `pg_dump` backup restored into a fresh installation gives the same projects and tasks. | R | covered (`release-check.mts`) |
| S37-05 | An export from one installation, loaded with `workspace:import` into a fresh one, gives the same projects and tasks. | R | covered (`release-check.mts`) |

### M3 step 5: Dependency, licence and image scans

From section 5's M3 row and HLD 7. What the image ships is checked for licences that would stop people using or sharing it, and for known vulnerabilities, in the package tree and in the built image.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S38-01 | The licence check passes a package whose licence is on the allowed list in `scripts/licences.json` (for `OR` one side, for `AND` both), and fails one that is not, or has none, naming the package, its version and its licence; exceptions are listed by name or prefix, each with a reason. | U | covered (`check-licences.test.mjs`) |
| S38-02 | Every production dependency of the project passes the licence check. | U | covered (`check-licences.test.mjs`) |
| S38-03 | CI fails on a high or critical advisory in the production dependencies (`npm audit --omit=dev`) and on a high or critical vulnerability with a fix in the built image (Trivy). | M | covered (manual: CI steps `npm audit` and Trivy in ci.yml; both passed locally on 2026-11-03) |

### M3 step 6: Install guides and settings reference

From PLAN.md M3 (docs and the non-expert install path). A guide for a 1 GB virtual server and one for your own computer, other reverse proxies, the connection budget and rolling upgrades, kept honest by tests that read them.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S39-01 | Every setting the server reads appears in the settings table of `docker/README.md`, and the table names none that it does not read. | U | covered (`install-docs.test.mjs`) |
| S39-02 | Every file, folder and `npm run` script the guides (and the repository's README) mention exists. | U | covered (`install-docs.test.mjs`) |
| S39-03 | Each guide explains before its first command how the first sign-in works (the setup token from the log) and that `APP_BIND` keeps the app private (before sign-in existed: a warning that there was none). | U | covered (`install-docs.test.mjs`) |

### M4 step 1: Dependency updates and contribution templates

From PLAN.md M4 and HLD 16. Update pull requests arrive by themselves, and issues and pull requests ask for what a maintainer needs. Auto-merge of passing patch updates waits for the owner's decision and branch protection.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S40-01 | Dependabot proposes updates weekly for npm (minor and patch together in one pull request, majors one by one), for GitHub Actions and for the Dockerfile's base image, with Conventional Commit titles. | U | covered (`community-files.test.mjs`) |
| S40-02 | A bug report asks for the version, how Plotstead runs (demo, Docker, without Docker), the steps, and what was expected and seen; a feature request asks for the problem first; blank issues are off and security reports go to SECURITY.md. | U | covered (`community-files.test.mjs`) |
| S40-03 | The pull request template lists every gate command AGENTS.md requires, the DCO sign-off and the scenario IDs the change covers. | U | covered (`community-files.test.mjs`) |

### M4 step 2: Architecture decision records and map

From HLD 16 and 17. Each decision in HLD section 17 has its own short record in `docs/adr/` saying what was decided, why, and whether the code has it yet, and `docs/ARCHITECTURE.md` is a contributor's map of the code.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S41-01 | Every decision in HLD section 17 has a file `docs/adr/NNNN-*.md` with the same number and title, a known status and a date; the index lists them all, and there are no others. | U | covered (`adr.test.mjs`) |
| S41-02 | Every link in the records, the index and the map points at a file that exists and, with a `#`, at a heading in it. | U | covered (`adr.test.mjs`) |
| S41-03 | Every folder and file the map names exists. | U | covered (`adr.test.mjs`) |

### M4 step 3: Governance and name policy

From PLAN.md M4 and HLD 16. Drafts for the owner to confirm: how the project is run and decided, and what forks may do with the name and logo.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S42-01 | GOVERNANCE.md covers roles, decisions, becoming and stepping down as a maintainer, releases and changes to itself, and links the maintainers list, the code of conduct, the security policy, the contribution guide and the name policy. | U | covered (`governance.test.mjs`) |
| S42-02 | TRADEMARKS.md says what anyone may do with the name and logo and what needs permission, and the README and the contribution guide link both documents. | U | covered (`governance.test.mjs`) |

### M4 step 4: The project website

From DESIGN.md 12 and PLAN.md M4. The landing page grows into the site for the announcement: a way to self-host next to the demo, three steps to run it, an install page, a screenshot of a task, and the questions self-hosters ask. Still static, readable without JavaScript, and in both themes.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S43-01 | The hero's second button is "Self-host it" and opens the install page; the header and footer link the install page and the full self-hosting guide; the hero still fits the first screen (S8-06). | E | covered (`website.spec.ts`) |
| S43-02 | "Run it in three steps" shows the commands to get, configure and start Plotstead, each one exactly as the install guides write it, and leads to the install page. | U, E | covered (`website.test.ts`, `website.spec.ts`) |
| S43-03 | The install page shows both guides from `docker/guides/` (the same text, so it cannot drift), each with its note on the first sign-in first, links to the rest of the documentation that open on GitHub, and code that scrolls inside its box rather than the page on a phone. | U, E | covered (`website.test.ts`, `website.spec.ts`) |
| S43-04 | The questions answer what self-hosters ask: cost, where the data is, hosting today (the setup token), working as a team, backups and moving, and tracking; each opens without JavaScript. | E | covered (`website.spec.ts`) |
| S43-05 | The site shows a real capture of a task open in the demo, in the page's theme. | E | covered (`website.spec.ts`; captured by `scripts/capture-screenshots.mts`) |
| S43-06 | The install page reads in full without JavaScript and has no WCAG 2.1 AA violations in either theme, or sideways scroll on a phone. | A, E | covered (`website.spec.ts`) |

### Exploratory round 1 (M4)

Found by trying the demo by hand on 2026-11-04 (desktop, keyboard). Each finding gets a scenario before its fix.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S44-01 | Escape in quick add, in the list or on the board, puts focus back on that group's or column's add button, so the keyboard keeps its place instead of starting again at the top of the page. | E | covered (`exploratory-1.spec.ts`) |
| S44-02 | `^monday` to `^sunday` (or `^mon` to `^sun`) set the due date to the coming such day, today included; the preview says so before the task is created, and the keyboard shortcuts list names the forms. | U, E | covered (`quick-add.test.ts`, `exploratory-1.spec.ts`) |
| S44-03 | `/projects`, the address every project's address starts with, shows the project list instead of "Page not found". | U, E | covered (`routes.test.ts`, `exploratory-1.spec.ts`) |
| S44-04 | A page that does not exist, and a project that does not exist, name the browser tab after themselves instead of keeping the previous page's name. | E | covered (`exploratory-1.spec.ts`) |
| S44-05 | A project that does not exist offers a way back to the project list, as the page-not-found screen does. | E | covered (`exploratory-1.spec.ts`) |
| S44-06 | Text fields stop at the limits the shared schemas set (project name 100 and description 5,000; task title 500 and description 50,000; quick add and new subtasks), so a long name cannot end in "Check the highlighted fields" with nothing highlighted. | E | covered (`exploratory-1.spec.ts`) |
| S44-07 | Letters typed straight after Ctrl+K, while the palette's code is still loading the first time, are kept in its field and filter the results once it has loaded; the next opening starts empty. | E | covered (`exploratory-1.spec.ts`) |
| S44-08 | Going to another page without the palette, such as with the browser's Back button, closes it, so it never stays open over a page it was not opened on. | E | covered (`exploratory-1.spec.ts`) |

### Export from the demo (exploratory round 2)

Found in round 2: someone who tries the demo and then installs Plotstead cannot take their projects along, because the demo keeps them in the browser and only the server can export. The demo now writes the same versioned export the server writes (M3 step 1), so `workspace:import` loads it. This replaces the demo half of S29-09.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S45-01 | The demo's data becomes an export of schema version 1 with every section and, in every row, every column the server's format lists: tasks with their number, subtasks and deleted ones, task labels in their order, history and comments; the project's next number follows its highest task. | U | covered (`demo-export.test.ts`) |
| S45-02 | A demo export loads with `workspace:import` into an empty workspace on the server, and exporting that workspace again gives the same projects, statuses, labels, tasks and comments. | I | covered (`demo-export.int.test.ts`) |
| S45-03 | In the demo, Settings offers Download export, which builds the file only when asked and saves `plotstead-export-<date>.json`, and says the file can be loaded into your own Plotstead; on the server the download is the server's own, as before. | C, E | covered (`settings-screen.test.tsx`, `exploratory-2.spec.ts`) |

### Exploratory round 3

Found by trying the demo by hand on 2026-11-04 (first steps in a new project).

| ID | Scenario | Level | Status |
|---|---|---|---|
| S47-01 | When this browser cannot keep the demo's data (storage blocked from the start, or a save that fails later, such as when storage is full), the demo's notice says changes last only until the page is closed, instead of saying they stay in this browser. | U, E | covered (`local-store.test.ts`, `exploratory-3.spec.ts`) |
| S47-02 | The demo and the landing page load without an uncaught error, so the prerendered page is kept as it is (a hydration mismatch makes React render it again and drops what the prerender set, such as the content security policy). | E | covered (`exploratory-3.spec.ts`) |
| S46-01 | A project with no tasks shows "No tasks yet" with New task above its board's columns, as the list does; New task opens quick add in the first column; the message goes once there is a task, and with filters on the columns' own empty text stays. | E | covered (`exploratory-3.spec.ts`) |

### Exploratory round 4

Found by trying the demo by hand on 2026-11-04.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S48-01 | Searching a project's tasks for a key ("WEB-12", in any case) or a number ("12") finds that task as well as tasks whose words match, on the browser store and on the server alike; another project's key finds nothing. | U, K | covered (`task-reference.test.ts`, `tasks.conformance.ts`) |

### Exploratory round 5

Found by trying the demo by hand on 2026-11-04.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S49-01 | The task drawer, on the list or the board, has Copy link: it copies a working address of the task on that page (without the list's filters) and says so, as the board card's menu does. | E | covered (`exploratory-5.spec.ts`) |

### Upcoming: what is due across every project

Asked for by the owner after exploratory round 5: one view of what is due, for people who run several clients' projects. Open tasks with a due date up to a week ahead, overdue ones first, from every active project, on the browser store and the server alike.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S50-01 | Upcoming lists the open tasks due on or before a day (today plus up to 30 days), overdue ones included, from every project that is not archived, subtasks too, and never done or deleted tasks or ones without a date; ordered by due date, then project key, then number; at most 200. | K | covered (`tasks.conformance.ts`) |
| S50-02 | A day that is not a date, or a range outside 0 to 30 days, is refused as invalid, by the browser store and by `GET /api/v1/tasks/upcoming`, which the OpenAPI document describes. | K, U | covered (`tasks.conformance.ts`, `api-docs.test.ts`) |
| S50-03 | Reading Upcoming scans no tenant table in full (query-plan check). | I | covered (`query-plans.int.test.ts`) |
| S50-04 | The sidebar's Upcoming opens a screen of the tasks grouped as Overdue, Today and Next 7 days, each with its key, title, project and due date; a task opens in its project; with nothing due it says so; the browser tab is named Upcoming. | E | covered (`routes.test.ts`, `upcoming.spec.ts`) |
| S50-05 | Upcoming has no WCAG 2.1 AA violations in either theme and no sideways scroll on a phone, where each title has a line of its own and is never cut short. | A, E | covered (`upcoming.spec.ts`) |
| S50-06 | On the server, Upcoming lists a task due today from Postgres under Today, at `/app/upcoming`, and ticking it done takes it off the list. | E | covered (`server-app.spec.ts`) |
| S55-01 | Upcoming shows each due date with its weekday ("Fri, Nov 6"), and the year only outside this one. | U | covered (`format.test.ts`) |
| S55-02 | Upcoming can look 7, 14 or 30 days ahead; the choice is kept in the address (`?days=30`), so it survives a reload and can be shared; anything else falls back to 7. | E | covered (`upcoming.spec.ts`) |
| S55-03 | `u` goes to Upcoming from any screen, is listed under Anywhere in Keyboard shortcuts, and never acts while typing (like every single-key shortcut, it is off when they are turned off). | E | covered (`upcoming.spec.ts`) |
| S51-01 | Ticking a task in Upcoming marks it done (its project's first done status) and it leaves the list; the notice offers Undo, which puts it back in the status it had; a failed save says so and keeps the task. | C, E | covered (`upcoming-screen.test.tsx`, `upcoming.spec.ts`) |
| S51-02 | Beside Upcoming in the sidebar, the number of overdue tasks shows, and screen readers hear it with the link's name; with none overdue there is no number. | E | covered (`upcoming.spec.ts`) |

### Duplicate a task

For repeated work (a monthly invoice, a quarterly filing) while there are no recurring tasks.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S52-01 | Duplicate, in the board card's menu and the task drawer, makes a new task with the same title, description, priority, labels, due date and subtasks, but no comments or history; a copy of a done task starts open, its subtasks always start open; the notice names the copy and Open shows it. | E | covered (`duplicate.spec.ts`) |

### Repeating tasks

Beyond the MVP: work that comes back (a monthly invoice, a weekly report). A task can repeat every day, week, month or year; completing it adds the next one. Both stores follow one rule (`src/shared/domain/repeat.ts`).

| ID | Scenario | Level | Status |
|---|---|---|---|
| S53-01 | The next due date follows the rule from the task's due date (or the day it was completed, when it has none): a day, a week, the same day next month (the 31st becomes the month's last day) or next year (29 February becomes the 28th). | U | covered (`repeat.test.ts`) |
| S53-02 | A task is created or edited with a repeat of daily, weekly, monthly or yearly, or none; any other value is refused. | K | covered (`tasks.conformance.ts`) |
| S53-03 | Completing a repeating task adds the next one in the project's first status, with the same title, description, priority, labels and assignee, the next due date and the repeat; the completed task keeps no repeat and its history says which task comes next; reopening and completing it again adds nothing. | K | covered (`tasks.conformance.ts`) |
| S53-04 | Moving a task between open statuses, or moving a done task, adds nothing; status changes that complete many tasks at once (a status becoming done) do not repeat them. | K | covered (`tasks.conformance.ts`) |
| S53-05 | Repeat is part of the export, and an export from before it existed still imports (its tasks do not repeat). | I | covered (`export.int.test.ts`) |
| S53-06 | In the drawer, Repeat sets and clears the repeat; repeating tasks show a repeat mark on their board card and list row; completing one on the board shows the next one in the first column. | E | covered (`repeat.spec.ts`) |
| S53-07 | The next one of a repeating task brings its live subtasks, open, in the first status, with their labels and their due dates moved on by the same repeat (none when they had none); deleted subtasks stay behind, and the subtasks themselves do not repeat. | K | covered (`tasks.conformance.ts`) |

### Review round: consistency after repeating tasks

Found by going back over the features added since the MVP.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S54-01 | Duplicating a repeating task gives a copy that repeats the same way. | E | covered (`repeat.spec.ts`) |
| S54-02 | Upcoming shows the repeat mark on repeating tasks, like cards and list rows. | E | covered (`repeat.spec.ts`) |
| S54-03 | Quick add takes `*daily`, `*weekly`, `*monthly` or `*yearly` to make the new task repeat, says so under the field, and the shortcuts list names it; any other `*word` stays in the title. | U, E | covered (`quick-add.test.ts`, `repeat.spec.ts`) |

### Bulk actions in the list

The list's reserved selection column (LLD-frontend 4.3), for tidying many tasks at once.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S56-01 | Each list row has a checkbox named after its task, and each group's header a checkbox that selects every task shown in it (mixed when only some are); a selection shows a bar saying how many are selected, with Status, Priority, Delete and Clear selection; Clear and Escape in the bar empty it. An archived project's list has no checkboxes. | E | covered (`bulk.spec.ts`) |
| S56-02 | Choosing a status in the bar moves every selected task there, clears the selection and says how many moved; Undo puts each back in the status it had. | E | covered (`bulk.spec.ts`) |
| S56-03 | Choosing a priority in the bar sets it on every selected task; Undo puts each priority back. | E | covered (`bulk.spec.ts`) |
| S56-04 | Delete in the bar asks once ("Delete 3 tasks?"), deletes them all and offers Undo, which restores them; when some cannot be saved the notice says how many failed. | U, E | covered (`run-each.test.ts`, `bulk.spec.ts`) |
| S56-05 | With a selection, the list has no WCAG 2.1 AA violations in either theme, and on a phone the bar sits above the add bar with no sideways scroll. | A, E | covered (`bulk.spec.ts`) |

### Bulk actions, follow-up

| ID | Scenario | Level | Status |
|---|---|---|---|
| S57-01 | The bar's Due date sets Today, Tomorrow or In a week (from today) on every selected task, or clears it; the notice says how many changed and Undo puts each date back. | E | covered (`bulk.spec.ts`) |
| S57-02 | `x` selects the list task that has focus (its link or a control in its row), or clears it when selected; it is listed under "In a list or on a board" and never acts while typing. | E | covered (`bulk.spec.ts`) |
| S57-03 | In the list, `j` and `k` move from the row that holds focus when it is on one of the row's controls (its status or priority), not from the first task. | E | covered (`bulk.spec.ts`) |

### Saved views

From the post-MVP backlog (PLAN 6, "saved filters"). A project's filters, sort and grouping saved under a name, in this browser, for the lists people open every day ("Urgent this week", "Waiting on client"). The address already holds that state, so a view is that address with a name.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S59-01 | A view keeps the filters, search, sort and grouping but not the open task or collapsed groups; stored views that are unreadable are ignored, at most 20 are kept, and saving under a name already used (in any case) replaces that view. | U | covered (`saved-views.test.ts`) |
| S59-02 | After filtering, Saved views offers Save view; the named view is listed there, choosing it after clearing the filters brings them back (and the address with them), the button then names the view, and views survive a reload. | E | covered (`saved-views.spec.ts`) |
| S59-03 | Views belong to their project, and one saved in the list applies on the board too. | E | covered (`saved-views.spec.ts`) |
| S59-04 | The view in use can be deleted from Saved views; with nothing filtered, sorted or grouped there is nothing to save, and Saved views says how views are made. | E | covered (`saved-views.spec.ts`) |
| S59-05 | Saved views and the save dialog have no WCAG 2.1 AA violations in either theme, and Saved views fits a 320 px phone. | A, E | covered (`saved-views.spec.ts`) |

### Quick add keeps what is typed

Found by the golden path after saved views: text typed for the next task while the first one was being saved, in a project with no tasks yet, disappeared.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S60-01 | In quick add, the next title typed while the previous task is still being saved is kept, also when it is the project's first task and the empty list turns into the list; pressing Enter then adds it. | E | covered (`quick-add-draft.spec.ts`) |

### Release v0.1

From PLAN.md M3 (release workflow, one-click templates) and M4 (semantic versions with a changelog). Scenarios written before building. Checklist: a wrong tag, a missing date, the gates before tagging, a hosting template that sets only real settings.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S62-01 | A release's notes are its section of `CHANGELOG.md`; a tag that is not `package.json`'s version, or a section without its date, is refused before the image is published; the changelog has a section for the current version. | U | covered (`release.test.mjs`) |
| S62-02 | `docs/RELEASING.md` names only real npm scripts and files and runs every gate before the tag. | U | covered (`release.test.mjs`) |
| S62-03 | The Render blueprint sets only settings in the settings reference, including the database, the setup token and the proxy, checks the real health address on the image's port and uses the Compose file's Postgres version; its guide passes the install-guide checks and is on the install page. | U | covered (`release.test.mjs`, `install-docs.test.mjs`, `website.test.ts`) |

### Design notes follow-up

From the review of the design skills (docs/design-skills-notes.md, 2026-12-06). Scenarios written before building. Checklist: a focus style removed without a replacement, a "what works today" list behind what shipped.

| ID | Scenario | Level | Status |
|---|---|---|---|
| S63-01 | The command palette's search field shows the accent focus outline, inside the field, while it has the keyboard. | E | covered (`m15-palette.spec.ts`) |
| S63-02 | The landing page's "What works today" lists working as a team and taking your data with you, and has an even number of features, so the two-column grid has no gap. | E | covered (`landing.spec.ts`) |

### Later milestones

Scenario lists for these are written in full before each milestone starts, from the sources given. The headline scenarios are fixed now.

| Milestone | Sources | Headline scenarios |
|---|---|---|
| M2 Server and database | LLD-backend 4, 11 | Data survives a server restart; the browser store and the HTTP API pass one conformance suite (K); 20 concurrent creates give gap-free numbers; concurrent moves never lose or duplicate tasks and never deadlock; stale text edits return 409; keyset pages have no duplicates or gaps; migrations run from empty and from the previous release; login and setup token flow. |
| M2.5 Team | LLD-backend 4, 11; LLD-frontend 4.8 | Invite link works once (concurrent accepts give exactly one success); expired or revoked link is refused; roles limit actions per the permission matrix; the last owner cannot be removed; comments and history merge in the timeline; statuses editor and labels manager; axe on every screen. |
| M3 Release | PLAN.md 8 | On a clean machine `docker compose up` works; custom domain; backup and restore; upgrade to a newer image keeps data; export imports into a fresh instance; runs in 1 vCPU and 1 GB with a seeded workspace; p95 list and board times on 10k tasks; dependency, licence and container scans. |
| M5 Multi-tenant | LLD-backend 11 | Workspace A can never read or write workspace B's data, checked per endpoint, first in the app layer and again with row-level security on. |

## 6. Gaps in finished steps

- S7-10: the visual review on a real phone, in light and dark, needs the owner. The emulated review (390 px, every screen and the menu, both themes) found nothing to fix.
- S8-04: feedback from 5 to 10 target users and the go, adjust or stop decision; the owner records them in docs/demo-feedback.md.

Steps 1 to 6 have none. The catch-up on 2026-10-19 closed all 16 gaps from steps 1 to 3 and corrected S0-05, which had been marked covered without a test. Writing the missing tests found three real bugs, each fixed in the same change:

- S3-03: closing the phone menu with Escape left keyboard focus nowhere; it now returns to the menu button.
- S3-13: a save in another tab silently wiped unsaved edits in project settings; edits are now kept and the conflict is reported.
- S3-20: open menus hid the page from screen readers while it stayed focusable; menus are now non-modal.

## 7. Keeping the plan and the tests in step

`npm run check` runs `scripts/check-test-plan.mjs`. It fails when a scenario is marked covered but no test carries its ID, or when a test names an ID the plan does not have. It also lists the open gaps, so a step's pull request shows at a glance whether the step is done.
