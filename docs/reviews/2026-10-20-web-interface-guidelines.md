# Web interface guidelines review (M1 step 7, S7-08)

Date: 2026-10-20. Checked `src/components`, `src/features`, `src/app/globals.css` and `src/theme/tokens.css` against the Vercel Web Interface Guidelines (fetched the same day), together with the step 7 browser tests. Each finding is either fixed in this step or recorded with where it will be handled.

## Fixed in step 7

| Area | Finding | Fix |
|---|---|---|
| Focus | Keyboard focus could stop under the sticky top bar, and on phones under the quick-add bar. | `scroll-padding` from `--scroll-clearance-top` and `--scroll-clearance-bottom` (S7-11). |
| Focus | Chrome's date field moves focus to its calendar button, which showed no focus ring. | `input:focus-within` gets the same ring as `:focus-visible` (S7-12). |
| Focus | Form dialogs opened with focus on the close button instead of the first field. | Dialogs focus their first field when they have one (S7-07). |
| Contrast | Error text (`--danger`, `#DC2626`) was 4.39:1 on the sidebar's `--surface-muted`. | Darkened to `#C81E1E` (4.99:1 or more on every light surface; S7-02). |
| Keyboard | Enter on a board card within 300 ms of a keyboard drop was ignored (the guard is for mouse clicks that end a drag). | The guard ignores keyboard clicks (S7-07). |
| State | Search text typed just before switching view was lost, and a replace navigation could undo a click made straight after it. | The search field sends pending text when it loses focus; replace navigations use `location.replace`, not the `history.replaceState` that Next.js patches (S7-16). |
| Security | zod's `eval` probe was reported by the demo's content security policy. | `src/shared/zod.ts` turns the probe off; lint makes every schema import `z` from there (S7-06). |
| Typography | Counts (columns, groups, projects, subtasks) used proportional digits, so they shifted as numbers changed. | `tabular-nums` on every count. |
| Forms | The project key field could start in lower case on phone keyboards. | `autoCapitalize="characters"` (the value was already upper-cased). |

## Checked and passing

- No `transition: all`, no click handlers on `div` or `span`, no `autoFocus`, no blocked paste, zoom never disabled.
- Animations change only `transform`, `opacity` and `background-position`, and stop under reduced motion.
- Dates and numbers go through `Intl` (`src/lib/format.ts`); copy uses `…` and curly quotes.
- `color-scheme` per theme and a `theme-color` meta kept in step with the theme.
- Headings `text-wrap: balance`, paragraphs `pretty`; long names truncate with `min-w-0`.
- Modals, sheets, menus, the drawer and the sidebar contain their scroll (`overscroll-contain`).
- Task keys and project keys are marked `translate="no"`.
- Inputs have labels, `name`, `autocomplete="off"` where browser suggestions make no sense, and inline errors.

## Deliberate differences from the guidelines

| Guideline | OpenTrack | Why |
|---|---|---|
| Title Case for headings and buttons | Sentence case everywhere | DESIGN.md section 10: many languages have no title case, and translation is a goal. |
| Virtualise large lists | Pages of 50 rows per group and 30 cards per column, and `content-visibility: auto` on list rows | Keeps the page light without virtualisation's cost to find-in-page and screen readers; full virtualisation waits for a measured need (LLD-frontend 4.3). Checked with 5,000 tasks (S7-15). |

## Recorded for later

| Finding | Where it will be handled |
|---|---|
| Each list row has 8 tab stops (Chrome's date field alone takes 4), so crossing a long list by Tab is slow. A grid with arrow-key movement between cells would make it one stop per row. | **Answered in M1.5 step 1** (TEST-PLAN S9-04 to S9-06): Down and Up (and `j`, `k`) jump between tasks, on the board Left and Right between columns. Tab order is unchanged, so every inline control stays reachable; a full grid stays open if testers ask for it. |
| Leaving project settings with unsaved edits does not warn; the task drawer already does (text autosave). | **Answered in M1.5 step 1** (TEST-PLAN S9-07): in-app links and closing the tab ask first. The browser's Back button is not intercepted (a static site cannot stop it cleanly); recorded. |
