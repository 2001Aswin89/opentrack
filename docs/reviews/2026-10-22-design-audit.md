# Design audit (M1.5 step 8, S16-01)

Date: 2026-10-22. The app was checked against the `redesign-existing-projects` checklist (typography, colour and surfaces, layout, states, content, components, icons, code quality, omissions), in light and dark, at 1280 px with and without the task drawer, and at 375 px on a phone. DESIGN.md is the reference: where the checklist and DESIGN.md disagree, DESIGN.md wins and the reason is recorded below. Each finding is fixed in this step or recorded with where it will be handled.

## Fixed in step 8

| Area | Finding | Fix |
|---|---|---|
| Layout | List column headers sat at different heights: plain headers at the top, sortable headers centred (from step 7's switch to `div` rows). | Header rows centre their cells. |
| Layout | In narrow lists (phone, or the drawer open) a long title wrapped under its task key, and a key could break at its hyphen ("MBW-" / "9"). | Key and title share one line and the title truncates (DESIGN.md 9); labels wrap below. Keys never break, in rows and on board cards. |
| Layout | "Unassigned" and "In progress" were cut short in their columns at 1280 px. | Status and assignee columns are 144 px; the Updated column shows only on lists at least 1,024 px wide, so titles keep their room. |
| Layout | "7 minutes ago" wrapped onto two lines in the Updated column. | The column is 112 px and its text stays on one line. |
| Consistency | A row's due date showed as "10/21/2026" (browser locale), and the date field it turns into showed "21-10-2026" (operating system format), while the rest of the app shows "21 Oct". | Rows show the due date like the rest of the app (icon, "21 Oct", red when overdue, amber when due soon) and say it the same way to screen readers ("Overdue, due 21 Oct"). The date field appears when it is used. |
| Motion | About twenty hover colour changes (field triggers, rows, sort headers, view tabs, sidebar and breadcrumb links, group toggles, label picker rows, cards) were instant; DESIGN.md 8 asks for 120 ms. | A `transition-feedback` utility (colour, background and border at `--motion-fast`, instant under reduced motion) on each of them. |

## Checked and passing

- Typography: Geist and Geist Mono; 400, 500 and 600 weights; `tabular-nums` on counts; headings `text-wrap: balance`, paragraphs `pretty`; sentence case; reading width capped.
- Colour: one neutral family (zinc), one accent, an off-black dark canvas (`#09090B`), shadows tinted to the text colour, every pair contrast-checked (DESIGN.md 3.8).
- Layout: `min-h-dvh`, never `100vh`; page and site width tokens; a z-index scale with nothing outside it.
- States: hover and pressed (`scale(0.98)`) on buttons; focus rings everywhere (also inside list rows, which now have paint containment); skeletons shaped like the content; designed empty, no-match, error and not-found screens; the current page marked in the sidebar and tabs.
- Content: realistic sample projects and people; no exclamation marks, no "Oops"; plain verbs on buttons.
- Icons: Phosphor only, one weight; a favicon and app icons.
- Code: landmarks, a skip link, alt text, share previews.

## Deliberate differences from the checklist

| Checklist suggestion | OpenTrack | Why |
|---|---|---|
| Grain, noise, background images, mesh gradients, glass effects, spotlight borders | Flat surfaces | DESIGN.md 2: calm over clever, content first. A work tool used all day should not decorate its background. |
| Staggered entrances, scroll reveals, parallax, spring physics, smooth-scroll inertia | Motion only as feedback | DESIGN.md 8: no entrance animations, no scroll effects. |
| Asymmetric or broken grids, overlapping elements, more whitespace | Predictable, compact layout | DESIGN.md 1 sets layout variety 2 and density 6 for the app; the landing page follows its own read. |
| Replace the left sidebar | Sidebar, list, board and drawer | DESIGN.md 2, principle 4: familiar beats novel for people moving from Trello, Asana or Jira. |
| Scale or move elements on hover | Colour changes only; scale on press | DESIGN.md 8. |
| Keep accent saturation under 80% | `#2563EB` (about 83%) | Chosen for 5.2:1 contrast on white and checked with every pair (DESIGN.md 3.3, 3.8). Anyone can change it in `tokens.css` or with `THEME_FILE`. |
| Cards without borders | Bordered cards for board cards and settings sections | DESIGN.md 9 gives board cards a border and elevation 1 (they can be picked up); settings sections use the same card so each reads as one unit. |
| Privacy and terms links, cookie consent | A line in the sidebar: everything stays in this browser | The demo sets no cookies and sends nothing anywhere. The real app's pages get legal links when hosting is offered (M5). |

## Recorded for later

| Finding | Where it will be handled |
|---|---|
| On phones the search, filters, grouping and columns take three rows of 44 px controls before the first task. | **Done in M1.5 step 9** (S17-01, S17-02): the search field and one Filters button that opens a sheet. |
| The "Low" priority icon (`CellSignalLow`) is faint at 14 px in the muted colour and can read as a dot. | Revisit with the priority icons in DESIGN.md 3.6 after the testers' feedback. |
| List rows with labels take two lines when the title column is narrow. | Acceptable at these widths; revisit if testers find the list uneven. |
