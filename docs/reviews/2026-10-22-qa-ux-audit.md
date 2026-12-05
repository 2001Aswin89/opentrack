# Answer to the QA, UI and UX audit of 22 Oct 2026

The tester checked the demo at 1410 × 840 in both themes. This note answers every item: fixed in QA round 1 (TEST-PLAN S20, with the test that guards it), already fixed in a later build than the one tested, a deliberate design decision, or planned for a later milestone. Thank you for the careful report, and for cleaning up the test data.

Building this round also brought up a separate finding: Next.js 16.4.0 has a critical security advisory, and the build stopped for it. It is fixed by moving to 16.4.2 (its own pull request, before this round).

## Headline findings

| # | Answer |
|---|---|
| 1. Time logging | Not built yet, on purpose: time tracking is backlog item 2 in PLAN.md section 6, after v0.1, and the owner has it in hand. Nothing in this round touches it. |
| 2. Users and access control | Not built yet: members, invites and roles are M2.5 and need sign-in, which comes with the server in M2. The demo has one person by design. |
| 3. Dashboard and reports | Not in v0.1 (PLAN.md section 3); dashboards and reports are backlog item 7, and time reports depend on item 2. |
| 4. Too small and flat | A design decision, not a defect: DESIGN.md section 1 sets a calm, compact work tool (density 6, layout variety 2), with 14 px body text, 32 px controls and one accent. The owner can change the scale in `src/theme/tokens.css` in one place if testers agree with you; recorded below with the other design suggestions. |
| 5. Not responsive | It is: the layout uses Tailwind's width breakpoints and container queries in the components, not media queries in the tokens file. Under 768 px the sidebar becomes a menu, the board shows one column with a switcher, the drawer fills the screen and quick add moves to a bottom bar (DESIGN.md 6.2), checked by phone-width tests and axe. This round also put the phone filters into one sheet (M1.5 step 9). |

## Functional bugs

| # | Answer |
|---|---|
| B1 | **Fixed** (S20-01). A click made while a dialog, sheet, menu or popover was fading out landed on the fading overlay. Closing layers now let clicks through; Radix sets an inline `pointer-events: auto` on dialog overlays, so the rule uses `!important`. |
| B2 | **Kept**, with a reason. Quick add opens at the top of the column so the new task lands where you are looking (LLD-frontend 4.6), and Escape closes it. The mis-click needs a click on the moving card within the same moment; we will revisit if testers keep hitting it. |
| B3 | **Kept**: from 1280 px the drawer sits beside the board so both stay visible (DESIGN.md 6.2), which narrows the board. The drawer now keeps the board's scrollbar at the bottom (B4), and the board's columns share the width (V6). |
| B4 | **Fixed** (S20-14). The board fills the page's height, so its sideways scrollbar sits at the bottom of the window. |
| B5 | **Fixed** (S20-04): Shift+Enter in quick add creates the task and opens it. Quick add also takes `!high`, `^tomorrow`, `#label` and `@me` for priority, due date, labels and assignee (shown under the field while typing). |
| B6 | Could not reproduce in the current build: both New project dialogs say "Enter a project name." for an empty name. Guarded by S20-02 at your window size. |
| B7 | **Fixed** (S20-03). Form dialogs open near the top and grow downwards, so an error never moves them; the project name and key are one above the other, so the key's error and help have the full width. |
| B8 | Not a bug: the sample tasks are created directly in their status, so their history starts with "Created the task". Status, priority, assignee, labels, dates and subtask changes are recorded (tests S4-18 and S19-05). |
| B9 | **Fixed for delete** (S20-05): "Task deleted" now has Undo, which brings the task and its subtasks back and says so in its history. Undo for moves and status changes is not planned for v0.1 (a move is one drag back). |
| B10 | **Fixed** (S20-06): the tab reads, for example, "MBW-1 Design the home page · Malabar Bakes website · List · Plotstead demo". |
| B11 | **Fixed** (S20-07): "Priority: High", or "Priority: Urgent +1" for more. |
| B12 | **Fixed**: list rows since M1.5 step 8, and now the drawer too (S20-08), show dates as cards do ("24 Oct"), with "Add a due date" when empty; the date field appears when you use it. |
| B13 | **Changed, not disabled** (S20-09): DESIGN.md 9 keeps buttons enabled until a request starts, because disabled buttons cannot explain themselves. "Unsaved changes" now shows beside Save, and Save with nothing changed says "No changes to save." |
| B14 | **Fixed** (S20-10): the help uses the project's key ("such as MBW-12"), and the New project help uses the key being typed. |
| B15 | **Fixed** (S20-11): a card's full title shows on hover. |
| B16 | **Fixed** (S20-12): the card's menu now has Open, Copy link and Delete task (with the usual confirmation and Undo), besides the moves. A right-click menu is not planned; the ⋯ button works with the keyboard. |

## Visual glitches

| # | Answer |
|---|---|
| V1 | **Fixed in M1.5 step 8**: status and assignee columns are wide enough, and Updated shows only on wide lists. |
| V2 | **Fixed in M1.5 step 8**: the time stays on one line, with the full timestamp on hover. |
| V3 | **Fixed in M1.5 step 7**: rows show the date as text; the clear button appears only while editing. |
| V4 | **Kept**: each group is its own table so screen readers announce its name and size, and the headers stay with their columns when groups collapse. |
| V5 | **Fixed** (S20-13): the signal icons are drawn in duotone, so Low shows one bar of four instead of a dot. |
| V6 | **Fixed** (S20-14): columns share the width between 256 and 420 px. |
| V7 | **Fixed** (S20-15): "No tasks" sits right under the column's header. |
| V8 | **Kept for now**: the project list uses the same reading width as settings (DESIGN.md 6.1). A wider table with more columns comes with members and progress (M2.5). |
| V9 | **Kept**: checkboxes use the accent colour (DESIGN.md 9), and native date fields give phones and screen readers their built-in pickers. Only the shown date was restyled (B12). |
| V10, V11, V13, V14 | **Design suggestions**, recorded for the owner with section 4 below. Several need features that are not built yet (avatars, members, timer, progress). |
| V12 | Checked: dark-mode secondary text measures 5.0 to 6.1:1 on every surface, above the 4.5:1 minimum; axe checks every screen in both themes. |

## Section 4 (design system) and section 5 (missing features)

These are useful, and most are product decisions for the owner rather than defects:

- **Design system (4.1):** type scale, control sizes, surfaces, accent use, radius, icon set and motion are set in DESIGN.md and `tokens.css`, and change in one place. Lucide is not adopted: Phosphor was chosen to avoid the default look (DESIGN.md 7).
- **Layout and navigation (4.2), UX (4.3):** many already exist: the command palette (Ctrl+K), sortable columns, Group by (status, priority, none), filters kept in the address, overdue and due-soon colours in the list, the unsaved-description warning, and shortcut hints in tooltips and the shortcuts list (`?`). Saved views, bulk actions, inline title editing in rows, onboarding and richer headers are recorded for after v0.1.
- **Missing features (5):** custom statuses and the labels manager are now built (M2.5 steps 1 and 2). Markdown descriptions are built (M1.5 step 5). The rest follows PLAN.md: members, comments and the assignee picker in M2.5; export and import in M3; time tracking, client sharing, views and integrations in the post-v0.1 backlog.
