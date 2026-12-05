# Design System

Plotstead. Status: **Draft v0.1**.

This document explains **every visual and copy decision**: colours, type, spacing, shape, motion, component appearance, and writing style. The actual values live in code, in one file (section 0). [LLD-frontend.md](LLD-frontend.md) owns behaviour and links here for appearance; [HLD.md](HLD.md) records only the decisions. Every colour pair below was checked against WCAG 2.1 contrast ratios before it was written down (section 3.8).

---

## 0. How to change the look (one place)

Every design value (colours, radius, shadows, fonts, motion timings, z-index layers) is a CSS variable defined in **one file: `src/theme/tokens.css`**. Nothing else in the codebase contains a colour value or a design constant; components only reference the variables, and lint rules reject raw values (section 14).

| Who | How to change colours or other design values | Rebuild needed |
|---|---|---|
| Someone forking or contributing | Edit `src/theme/tokens.css` (light values on `:root`, dark values on `.dark`). The whole app, the demo and the marketing page follow. | Yes (normal build) |
| Someone running the Docker image | Write a CSS file that overrides any variables (for example `:root { --accent: #0F766E; }`), mount it into the container, and set `THEME_FILE` to its path. The app serves it at `/theme.css`, after the built-in tokens. | No (restart only) |
| SaaS operators, per workspace (M5, later) | A workspace setting for the accent colour, injected through the same variables. | No |

Adding a **new category colour** (section 3.5) means adding its name to `src/shared/palette.ts` and its variables to `tokens.css`; a unit test fails if the two lists disagree. The tables in this document describe the **shipped defaults**; when they and `tokens.css` differ, `tokens.css` is right and this document is updated in the same change.

## 1. Design read

| Surface | Read | Layout variety | Motion | Density |
|---|---|---|---|---|
| **The app** (board, list, drawer, settings) | A calm, document-like workspace for freelancers and small businesses. Close to Notion and Linear: quiet chrome, content first, one accent colour, light and dark themes. | **2** (predictable; people use it all day) | **3** (feedback only) | **6** (daily app, compact lists) |
| **Marketing site** (landing page, demo intro) | A plain, confident one-page site that shows the real product and explains "free and self-hosted" in a sentence. | 6 | 4 | 3 |

The dial scale is the one used by the installed design skills (1 = minimal, 10 = maximal).

## 2. Principles

1. **Calm over clever.** Nothing moves, glows or competes unless it tells the user something.
2. **Content first.** Chrome (sidebar, toolbars, borders) stays quiet so task titles and descriptions carry the page.
3. **One accent.** The accent marks interactivity and selection. Categories use their own muted palette (section 3.5).
4. **Familiar beats novel.** Sidebar, list, board and side drawer are what people switching from Trello, Asana or Jira expect.
5. **Keyboard first, touch friendly.** Every action works by keyboard; every target is large enough on touch screens.
6. **Every state is designed.** Loading, empty, error and populated, for every view.
7. **Readable in any script.** Layouts survive long words, other languages and 200% text size.

---

## 3. Colour

Tokens are CSS variables defined in `src/theme/tokens.css` on `:root` (light) and `.dark` (dark), and exposed to Tailwind v4 through `@theme inline` in `globals.css`, which contains no values of its own. Components use tokens only; raw colour values anywhere outside `tokens.css` are lint errors. Category colours are variables named `--cat-<name>-fg`, `--cat-<name>-bg` and `--cat-<name>-dot`.

### 3.1 Surfaces and lines

| Token | Light | Dark | Use |
|---|---|---|---|
| `--canvas` | `#FAFAFA` | `#09090B` | App background behind content |
| `--surface` | `#FFFFFF` | `#121214` | Main content panels, list rows, drawer |
| `--surface-muted` | `#F4F4F5` | `#1A1A1D` | Sidebar, table header, hover rows, board column background |
| `--surface-raised` | `#FFFFFF` | `#202024` | Cards, popovers, menus, dialogs (with elevation, 5.4) |
| `--border` | `#E4E4E7` | `#27272A` | Dividers and card outlines (decorative) |
| `--border-strong` | `#8A8A93` | `#6E6E78` | Input, checkbox and select outlines (needs 3:1 contrast) |

### 3.2 Text

| Token | Light | Dark | Use |
|---|---|---|---|
| `--text` | `#18181B` | `#F4F4F5` | Primary text |
| `--text-secondary` | `#52525B` | `#A1A1AA` | Descriptions, secondary labels |
| `--text-muted` | `#6B6B73` | `#8E8E97` | Metadata, timestamps, placeholders |

Body text is never pure black; dark-theme text is never pure white.

### 3.3 Accent and interactive

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `#2563EB` | `#60A5FA` | Links, focus ring, selected nav item marker, checked controls, drop indicator, progress |
| `--accent-strong` | `#1D4ED8` | `#93C5FD` | Accent text on `--accent-subtle`, link hover |
| `--accent-subtle` | `#EFF6FF` | `#172554` | Selected rows, selected cards, text selection |
| `--accent-fill` | `#2563EB` | `#2563EB` | Background of the rare accent button; text on it is `#FFFFFF` |
| `--accent-fill-hover` | `#1D4ED8` | `#1D4ED8` | Accent button hover |
| `--ink` | `#18181B` | `#F4F4F5` | **Primary buttons** (ink fill) |
| `--ink-fg` | `#FAFAFA` | `#18181B` | Text on primary buttons |
| `--ink-hover` | `#3F3F46` | `#D4D4D8` | Primary button hover |

Primary buttons are ink, not accent: the interface stays calm and the accent keeps its meaning ("this is interactive or selected"). The accent-filled button is reserved for at most one onboarding call to action.

### 3.4 Semantic

| Token | Light | Dark | Use |
|---|---|---|---|
| `--danger` | `#C81E1E` | `#F87171` | Overdue dates, destructive actions, errors |
| `--danger-fill` | `#DC2626` | `#DC2626` | Destructive button background (text `#FFFFFF`) |
| `--danger-fill-hover` | `#B91C1C` | `#B91C1C` | Destructive button hover |
| `--warning` | `#B45309` | `#FBBF24` | Due within 2 days, warnings |
| `--success` | `#15803D` | `#4ADE80` | Success messages |

Colour is never the only signal: overdue also shows an icon and the word "Overdue" for screen readers; errors always have text.

### 3.5 Category palette (labels and projects)

Labels and projects pick from **nine named colours**, never free hex values. The database stores the **name** (for example `teal`), so each colour can render correctly in both themes.

| Name | Chip text / background (light) | Chip text / background (dark) | Dot (light / dark) |
|---|---|---|---|
| `gray` | `#55534E` / `#F1F1EF` | `#D4D4D8` / `#2A2A2E` | `#71717A` / `#A1A1AA` |
| `red` | `#9F2F2D` / `#FDEBEC` | `#FCA5A5` / `#3B1C1D` | `#DC2626` / `#F87171` |
| `orange` | `#8F4A13` / `#FBECDD` | `#FDBA74` / `#3A2414` | `#EA580C` / `#FB923C` |
| `yellow` | `#7A5600` / `#FBF3DB` | `#FDE68A` / `#362C10` | `#B7791F` / `#FACC15` |
| `green` | `#346538` / `#EDF3EC` | `#86EFAC` / `#1A3020` | `#16A34A` / `#4ADE80` |
| `teal` | `#22655A` / `#E4F2EF` | `#5EEAD4` / `#14302C` | `#0D9488` / `#2DD4BF` |
| `blue` | `#1F6C9F` / `#E1F3FE` | `#93C5FD` / `#152A44` | `#2563EB` / `#60A5FA` |
| `purple` | `#6A3E96` / `#F2EEF8` | `#C4B5FD` / `#2A2140` | `#9333EA` / `#C084FC` |
| `pink` | `#9C2F5A` / `#FBEEF3` | `#F9A8D4` / `#3A1B2A` | `#DB2777` / `#F472B6` |

New projects take the next unused colour in the order above (starting at `blue`), so a workspace looks varied without the user choosing.

### 3.6 Status and priority

Status **categories** carry meaning; custom statuses inherit their category's icon and colour.

| Category | Icon (section 7) | Colour |
|---|---|---|
| `todo` | Empty circle | `--text-muted` |
| `active` | Half-filled circle | `--warning` |
| `done` | Filled check circle | `--success` |

Priority uses signal-bar icons in `--text-secondary`; only **urgent** (4) is coloured, in `--danger`. Priority 0 (none) shows a faint dash.

### 3.7 Rules

- One accent per product. No gradients, glows or neon in the app.
- Shadows are tinted to the surface (section 5.4); no pure-black drop shadows.
- `color-scheme: light` / `dark` is set on `<html>`, and `<meta name="theme-color">` matches `--canvas`, so scrollbars, form controls and the mobile browser chrome follow the theme.
- Theme preference is **System / Light / Dark** in settings and the user menu; System is the default.

### 3.8 Verified contrast

Checked with the WCAG 2.1 relative-luminance formula:

- All text tokens on every surface they appear on: **4.6:1 or higher** (requirement 4.5:1). Lowest pairs: `--text-muted` on `--surface-muted` (4.81 light, 5.35 dark).
- Input outlines (`--border-strong`): 3.42 (light) and 3.71 (dark) on surfaces (requirement 3:1).
- Button text on every button background, including hover states: 4.5:1 or higher. Each filled button has its own hover token; borrowing text colours for hover backgrounds failed contrast in the dark theme and was rejected.
- Accent text and focus ring: 5.17 (light) and 7.36 (dark).
- Label chips: 4.98 to 11.06. Category dots: 3.30 to 12.22 (requirement 3:1 for graphics).
- Error text (`--danger`): 4.99 to 5.74 (light) and 5.54 to 7.19 (dark) on every surface. The first light value, `#DC2626`, was 4.39 on `--surface-muted` (the sidebar); the step 7 axe sweep found it and it was darkened.

A unit test recomputes these ratios from the token file, so a colour change that breaks contrast fails CI (LLD-frontend section 14).

---

## 4. Typography

### 4.1 Fonts

- **Geist Sans** for UI and text, **Geist Mono** for task keys, code and figures where alignment matters.
- Self-hosted through the `geist` npm package and `next/font` (or the same files in the demo build): **no requests to font services**, which keeps the no-outside-calls promise. `font-display: swap`.
- Licence: SIL Open Font License 1.1. The CI licence check allows OFL for bundled fonts.
- Fallback stack: `Geist, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Malayalam", sans-serif`. Geist covers Latin, Greek and Cyrillic; other scripts (Malayalam, Devanagari, Arabic...) fall back to system fonts automatically.

### 4.2 Scale

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `text-xs` | 12 / 16 | 400, 500 | Metadata, timestamps, chip text |
| `text-sm` | 13 / 20 | 400, 500 | Table cells, secondary UI, menus |
| `text-base` | 14 / 20 | 400, 500 | Default UI text, buttons, inputs (desktop) |
| `text-md` | 16 / 26 | 400 | Task descriptions and comments (reading text) |
| `text-lg` | 18 / 26 | 600 | Section titles in the drawer and settings |
| `text-xl` | 20 / 28 | 600 | Page titles |
| `text-2xl` | 24 / 32 | 600 | Empty-state and setup headings only |
| `text-3xl` | 30 / 36 | 600 | Marketing site section headings only |
| `text-display` | 36 to 56 (fluid) / 1.08 | 600 | Marketing site hero headline only |

Weights used: 400, 500, 600. No 700+ in the app.

### 4.3 Rules

- **Inputs are 16 px on touch devices** (`@media (pointer: coarse)`), so iOS does not zoom into fields.
- `font-variant-numeric: tabular-nums` on counts, dates, task keys and anything in columns.
- `text-wrap: balance` on headings, `text-wrap: pretty` on paragraphs. Reading text max width 72 characters.
- Sentence case everywhere (section 10). No uppercase micro-labels with wide letter-spacing; the only small-caps style is table column headers in `text-xs`, weight 500, `--text-muted`.
- Task keys (`WEB-12`) are Geist Mono, `--text-muted`, and carry `translate="no"`.

---

## 5. Space, size, shape, elevation

### 5.1 Spacing

4 px base: `1 = 4px, 2 = 8px, 3 = 12px, 4 = 16px, 5 = 20px, 6 = 24px, 8 = 32px, 10 = 40px, 12 = 48px`. Page padding: 16 px on phones, 24 px on tablet, 32 px on desktop.

### 5.2 Sizes

| Element | Desktop (fine pointer) | Touch (coarse pointer) |
|---|---|---|
| Button / input / select height | 32 px (28 px compact variant) | 44 px |
| List row | 36 px | 48 px |
| Icon button | 28 px square | 44 px square |
| Sidebar width | 248 px (collapsible to hidden) | off-canvas, 300 px |
| Top bar | 48 px | 52 px |
| Task drawer | 560 px wide (max 100vw) | full-screen sheet |
| Board column | 300 px | full width, one column at a time (section 6.2) |

### 5.3 Radius (one documented system)

| Element | Radius |
|---|---|
| Buttons, inputs, selects, icon buttons | 6 px |
| Label chips, status and priority badges | 4 px |
| Cards, popovers, menus, toasts | 8 px |
| Dialogs, drawer (open edge only), sheets (top corners) | 12 px |
| Avatars | full circle |

No pill-shaped buttons or containers.

### 5.4 Elevation

| Level | Light | Dark | Use |
|---|---|---|---|
| 0 | none | none | Everything in the page flow |
| 1 | `0 1px 2px rgb(24 24 27 / 0.06)` | `0 1px 2px rgb(0 0 0 / 0.4)` + `--border` | Board cards at rest |
| 2 | `0 8px 24px -6px rgb(24 24 27 / 0.12)` | `0 8px 24px -6px rgb(0 0 0 / 0.6)` | Popovers, menus, toasts, dragged card |
| 3 | `0 24px 48px -12px rgb(24 24 27 / 0.18)` | `0 24px 48px -12px rgb(0 0 0 / 0.7)` | Dialogs, drawer |

Dark theme relies more on surface steps (`--surface-raised`) and borders than on shadows.

### 5.5 Layers (z-index scale)

`sticky 10` (table headers, top bar), `sidebar-overlay 20`, `drawer 30`, `dialog 40`, `popover 50` (menus and pickers open inside drawers and dialogs), `toast 60`, `tooltip 70`, `drag-overlay 80`. No other values.

---

## 6. Layout

### 6.1 Shell

Sidebar (workspace, projects with colour dots, settings) + top bar (breadcrumb, search, new task, user menu) + content. Board and list use the full content width; settings and document-like pages use a 720 px column. Breakpoints: `sm 640`, `md 768`, `lg 1024`, `xl 1280`.

### 6.2 Responsive patterns

| Width | Pattern |
|---|---|
| **< 768 px (phone)** | Sidebar becomes an off-canvas drawer. **List view is the default.** The board shows **one column at a time** with a segmented column switcher at the top (swiping between columns is an extra, never the only way). The task drawer becomes a full-screen sheet with `env(safe-area-inset-*)` padding. Quick-add is a bottom bar above the safe area. Filters, Group by and Columns sit in a sheet behind one Filters button beside the search field. |
| 768-1023 px (tablet) | Sidebar collapsed by default; board columns 280 px with horizontal scroll; drawer overlays the content. |
| >= 1024 px (desktop) | Sidebar open; drawer sits beside the content on screens >= 1280 px, overlays below that. |

Scroll containers (board, columns, drawer, sheets, menus) use `overscroll-behavior: contain`. The page never scrolls horizontally except the board.

---

## 7. Iconography

- **Phosphor Icons** (`@phosphor-icons/react`), **regular** weight only, one family across the product. Two exceptions carry meaning: the done status icon is filled, and the Low, Medium and High signal icons are duotone, so their empty bars show and Low reads as one bar of four (QA round 1). Sizes: 16 px in controls and rows, 20 px in navigation and empty states.
- Icons use `currentColor`. Decorative icons have `aria-hidden="true"`; icon-only buttons have an `aria-label` and a tooltip.
- Fixed glyphs: status `Circle` / `CircleHalf` / `CheckCircle` (filled), priority `CellSignalLow` / `Medium` / `High` / `WarningCircle` (urgent), overdue `CalendarX`, drag handle `DotsSixVertical`, menu `DotsThree`.
- No hand-drawn SVG icons, no emoji as icons, no rocket-for-launch clichés.

---

## 8. Motion

| What | Duration | Easing |
|---|---|---|
| Hover, press, colour changes | 120 ms | `cubic-bezier(0.2, 0, 0, 1)` |
| Popover, menu, tooltip (fade + scale from 0.98) | 150 ms | same |
| Drawer, sheet, sidebar overlay (slide) | 220 ms | same |
| Toast in / out | 180 ms | same |
| Card lift on drag start (scale 1.02 + elevation 2) | 120 ms | same |
| Board and list reorder (items shifting) | dnd-kit sortable transition, 200 ms | same |

Rules:

- Motion is **feedback only**: acknowledging an action, showing where something went, or revealing a panel. No entrance animations on page load, no scroll-triggered effects, no looping animations. The only repeating motion is the skeleton shimmer while loading.
- Animate `transform` and `opacity` only. `transition: all` is banned (lint rule); list properties explicitly. Animations are interruptible.
- **`prefers-reduced-motion: reduce`**: slides and scales become instant or a plain fade, the skeleton shimmer stops, reorder shifts are instant.
- Active press feedback: `scale(0.98)` on buttons.

---

## 9. Components

Built in `components/ui` as our own shadcn-style components on Radix primitives, styled only with these tokens (no third-party default look).

| Component | Appearance and behaviour |
|---|---|
| **Button** | Variants: `primary` (ink), `secondary` (surface + `--border-strong` outline), `ghost` (no fill, hover `--surface-muted`), `danger` (`--danger-fill`), `accent` (onboarding only). Labels are specific verbs ("Create project", not "Submit"); one line at all widths. While saving, a shimmer sweeps across the button (in its own text colour) and it is marked busy; no spinners; the button is disabled only once the request starts. |
| **Input / textarea** | `--surface` background, 1 px `--border-strong` outline, label **above**, helper text below, error text below in `--danger` with an icon. Never placeholder-as-label. Placeholders end with "…" and show an example ("Search tasks…", "e.g. Send invoice to Asha…"). |
| **Select, combobox, date picker** | Radix-based popovers at elevation 2; full keyboard support; native `<select>` only on phones, styled with explicit colours for Windows dark mode. |
| **Checkbox** | 16 px, 4 px radius, checked = `--accent` fill; label and box share one click target. |
| **Label chip** | Category palette (3.5), `text-xs` weight 500, 4 px radius, 2 px / 6 px padding, max 160 px then truncate with full name in a tooltip. |
| **Status / priority** | Icon + text in lists; icon only on board cards, with the full value in the card's accessible name. |
| **Avatar** | Circle, initials on a category colour derived from the user id; image only when one exists; explicit width and height. |
| **Board card** | `--surface-raised`, elevation 1, 8 px radius, 12 px padding. Contents: title (2-line clamp), then a row of key, labels (max 3 + "+n"), due chip, priority icon, subtask count, avatar. The card is an `<a href>` to the task (LLD-frontend section 4.4). Hover: border becomes `--border-strong`. Selected: `--accent-subtle` background. Dragging: elevation 2, scale 1.02; the gap left behind shows a dashed `--border` placeholder. |
| **List row** | No card; rows separated by `--border` dividers, hover `--surface-muted`, selected `--accent-subtle`. Title is a link. Long titles truncate with ellipsis; the full title is in the drawer. In narrow lists the key sits beside the title on one line and labels wrap below. The due date reads as it does everywhere (icon, "21 Oct", red or amber) and becomes a date field when used. Columns: key, status and assignee from a medium-width list, Updated only on lists at least 1,024 px wide (M1.5 step 8). |
| **Drawer / sheet** | `--surface`, elevation 3, header with key + title + close button (aria-label "Close task"), sections separated by 24 px and dividers. |
| **Dialog** | Only for confirmations and short forms. Form dialogs open near the top of the window and grow downwards, so an error never moves them; closing layers let clicks through while they fade (QA round 1). Destructive confirmations name the object ("Delete task WEB-12?") and use a `danger` button labelled with the action ("Delete task"). |
| **Toast** | Bottom-right (desktop) or bottom above the safe area (phone), elevation 2, max 2 lines, optional action ("Retry", "Undo"; deleting a task offers Undo). In an `aria-live="polite"` region. No exclamation marks. |
| **Skeleton (shimmer)** | **Every loading state is a shimmer**: `--skeleton` blocks shaped like the final layout (board columns with cards, list rows, the project header, form fields) with a `--skeleton-highlight` sweep; it stands still under reduced motion. Never spinners or visible "Loading…" text; the busy region carries a hidden label for screen readers. |
| **Empty state** | 20 px icon, one-line heading (`text-2xl` only on first-run screens, otherwise `text-lg`), one sentence explaining what goes here, primary action. First-run project list offers **"Create project"** and **"Start from a template"**. No custom illustrations. |
| **Kbd** | Geist Mono `text-xs`, 4 px radius, `--surface-muted` background, `--border` outline. |
| **Focus ring** | `outline: 2px solid var(--accent); outline-offset: 2px` via `:focus-visible` only; never removed without this replacement. Sticky bars never cover the focused element: the page keeps `--scroll-clearance-top` (and, on phones, `--scroll-clearance-bottom`) clear as `scroll-padding`. |

---

## 10. Content and copy style

- **Voice**: plain, direct, second person ("Your tasks"), active voice ("Archive the project to hide it").
- **Case**: **sentence case** for everything, including headings, buttons and menu items. Many languages have no title case, and translation is a goal.
- **Punctuation**: "…" (single character), never "..."; no em-dashes or en-dashes as separators; no exclamation marks; curly quotes in prose.
- **Numbers**: numerals for counts ("3 tasks"); `Intl.NumberFormat` and `Intl.DateTimeFormat` with the browser locale; relative dates for the last 7 days ("2 days ago"), absolute dates otherwise ("12 Nov"), with the full date in a tooltip.
- **Errors** say what happened and what to do: "Couldn't save the title. Check your connection and try again." Never "Oops" or blame.
- **Empty states** say what the space is for and give one action: "No tasks yet. Add one with the button above or press C."
- **Glossary** (use exactly these words): workspace, project, task, subtask, status, label, priority, due date, member, invite, comment. Avoid issue, ticket, card (in copy), sprint, epic.
- **Banned words**: elevate, seamless, unleash, next-gen, revolutionize, supercharge, effortless.
- **Seed and demo data** use realistic freelancer and small-business work and varied, believable names (for example "Website refresh for Malabar Bakes", "Quarterly GST filing", "Logo options for Asha Textiles"). No "John Doe", "Acme" or lorem ipsum.
- Brand names, task keys and code are wrapped with `translate="no"`.

---

## 11. Accessibility requirements (design level)

- Contrast as in section 3.8; focus ring always visible on keyboard focus.
- Touch targets 44 px (section 5.2); desktop targets at least 24 px.
- **Single-key shortcuts** (`c`, `/`, `j`, `k`) are ignored while typing and can be **turned off in settings** (WCAG 2.1.4). A `?` key opens a shortcuts sheet (M1.5).
- Every drag action has a non-drag alternative ("Move to…" menu).
- Zoom is never disabled; layouts work at 200% text size and 320 px width.
- Async feedback (saving state, toasts, form errors) is announced through `aria-live="polite"` regions.

---

## 12. Marketing site

A one-page site published next to the demo on free static hosting (Demo gate), expanded for the announcement (M4).

- **Sections**: hero (positioning statement as the headline, one sentence of support, buttons "Try the demo" and "Self-host it"), a real product screenshot or short muted video of the board, "Who it's for", "Run it in 3 steps", shipped features only (no roadmap promises), cost and data ownership FAQ, footer with GitHub, docs and licence.
- **Rules** (from the `design-taste-frontend` skill): hero fits the first screen, supporting text under 20 words, at most one small label above headings per three sections, no fake product UI built from `<div>`s (use real screenshots from the demo), no logo wall until real users exist, same palette and fonts as the app, light and dark.
- **Assets**: real screenshots and a 10-15 second muted video (with a still fallback and `prefers-reduced-motion` handling) recorded from the demo. Image-generation skills (`imagegen-frontend-web`, `image-to-code`) can produce section mockups first when an image-generation tool is available.
- **Built at the Demo gate (2026-10-21)**: hero, a real board screenshot, "Made for people who run their own work" with a phone screenshot and the three sample projects, "What works today" (shipped features only), "Cost and your data" (questions that open without JavaScript), a closing "Try the demo", and a footer. Screenshots are captured from the demo in light and dark by `npm run screenshots` and shown in the page's theme. Differences from the plan above, until the self-hosted release (M3): the second button is "Source code" instead of "Self-host it", there is no "Run it in 3 steps" section, and there is no video yet. Type sizes `text-3xl` and `text-display` exist for this site only (section 4.2).
- **Expanded for M4 (2026-11-04)**: the hero's second button is now "Self-host it" (the install page); "Run it in three steps" shows the install guides' own commands; "What works today" ends with a real capture of a task open in the demo; the questions (now "Common questions") cover hosting without sign-in, working as a team, and backups. A new install page (`/install/`) renders `docker/guides/` at build time with the site's type, so the guides and the site never disagree; links to other repository files open on GitHub, and long commands scroll inside their box (focusable for the keyboard). The header and footer link the install page and the full self-hosting guide. Still no video.

## 13. Brand

- **Logo**: a simple mark that works at 16 px (favicon) and in one colour, built around the idea of a path or progress line; wordmark in Geist Sans 600. No mascots, no generic lightning bolts or sparkles.
- **Deliverables before the demo is public**: logo mark + wordmark (light and dark), favicon set (`favicon.svg`, 32 px PNG, `apple-touch-icon`), social share image (1200 x 630).
- The `brandkit` skill can generate identity boards once the name is settled and an image-generation tool is available; otherwise the mark is drawn as a simple geometric SVG by hand and reviewed at 16, 32 and 512 px.
- **Built at the Demo gate (2026-10-21)**: the mark is an open ring (the track) with a dot in its opening, one geometry in `src/components/brand/mark.json`. In the interface the ring takes the text colour and the dot the accent; in one colour both take the text colour. `npm run brand` makes the favicon (`icon.svg`, which follows the browser's light or dark setting), a 32 px PNG and the 180 px Apple icon (the mark on an `--ink` tile), and the 1200 x 630 share image, all from the tokens; a unit test fails if they fall behind. The wordmark is the product name from the catalog in Geist Sans 600, so a new name changes one line.

---

## 14. Implementation map

| Item | Where |
|---|---|
| **All design values** (colour, radius, shadow, z-index, motion, font stacks) | **`src/theme/tokens.css`**, the single source (section 0) |
| Tailwind mapping | `src/app/globals.css` imports `tokens.css` and maps variables with `@theme inline`; no values of its own |
| Runtime overrides (no rebuild) | `THEME_FILE` served at `/theme.css` after the built-in tokens |
| Component variants (sizes, styles) | One `cva` definition per component in `components/ui`, built only from token classes |
| Fonts | `geist` package via `next/font` in the root layouts (app and demo) |
| Icons | `@phosphor-icons/react`; imports of `lucide-react` are a lint error |
| Category colours | `src/shared/palette.ts` (names) + CSS variables per name |
| Theme bootstrap | Inline script (nonce in the app, hashed in the demo) sets `.dark` and `color-scheme` before paint |
| Visual review | `/dev/ui` kitchen sink: every component in every state, both themes, desktop and touch sizes |
| Lint rules | No colour values (hex, `rgb()`, `hsl()`, `oklch()`, Tailwind palette classes such as `bg-blue-600`) outside `tokens.css`, no arbitrary Tailwind values for colours, no `transition-all`, no `lucide-react`, no `dangerouslySetInnerHTML` outside the markdown renderer |
| Tests | Contrast of every pair in section 3.8 recomputed from `tokens.css`; every name in `palette.ts` has its `--cat-*` variables |

## 15. Which design skill to use when

[design-skills-notes.md](design-skills-notes.md) explains what the skills agree on, where they disagree and which side this product takes, and has a checklist for UI changes.

| Task | Skill |
|---|---|
| Checking real UI code (from M1 step 7 onward) | `web-design-guidelines` |
| App visual decisions not covered here | This document first; `minimalist-ui` for direction (its marketing rules don't apply in the app) |
| Landing page and README visuals | `design-taste-frontend`; `imagegen-frontend-web` or `image-to-code` when an image tool is available |
| Logo and identity | `brandkit` (needs an image tool) |
| Polish audit after M1 | `redesign-existing-projects` |
| Not for this app | `high-end-visual-design`, `gpt-taste`, `industrial-brutalist-ui`, the motion rules of `stitch-design-taste` and `design-taste-frontend-v1` (marketing devices that hurt a daily-use tool) |
