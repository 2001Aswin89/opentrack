# What makes good design, and what it means for Plotstead

Notes from reading every design skill installed for this project (2026-12-06), compared with
[DESIGN.md](DESIGN.md) and the code. DESIGN.md stays the rulebook; this page explains why its
rules are right, records where the skills disagree with each other and which side we take, and
lists what to check before any UI change.

Skills read: `design-taste-frontend` (and its v1), `minimalist-ui`, `redesign-existing-projects`,
`web-design-guidelines` (Vercel's Web Interface Guidelines), `high-end-visual-design`,
`gpt-taste`, `industrial-brutalist-ui`, `stitch-design-taste`, and the image skills
(`image-to-code`, `imagegen-frontend-web`, `imagegen-frontend-mobile`, `brandkit`).

## 1. What every skill agrees on

These hold whatever the style. A design that breaks them looks careless, however polished the rest is.

1. **Read the brief first.** Who uses it, how often and for what decides the look; taste does
   not. The same skill that asks for scroll animations on a landing page says dashboards and
   dense product UI are out of its scope.
2. **One accent, neutral everything else.** One grey family (warm or cool, never both), no pure
   black or white, saturation under 80%, no purple-blue "AI gradient", no glows.
3. **One shape system.** Pick the corner radii once, write the rule down, and follow it
   everywhere.
4. **Hierarchy from weight and colour, not size.** Headings that shout are a fault. Body text
   around 65 to 72 characters wide, balanced headings, no orphaned words.
5. **Every state is designed.** Loading (skeletons shaped like the result, not spinners), empty
   (says what goes here and offers one action), error (inline, says what to do next), and
   pressed, hover and focus states on every control.
6. **Cards only where elevation means something.** Otherwise group with space or a divider.
   Boxes inside boxes inside boxes read as clutter.
7. **Motion must have a reason.** Feedback, showing where something went, or revealing a panel.
   Only `transform` and `opacity`, never `transition: all`, always a reduced-motion version.
8. **Accessibility is part of the design.** Visible keyboard focus, labels above fields, 4.5:1
   text contrast, 44 px touch targets, zoom never disabled, colour never the only signal.
9. **Real content.** Real screenshots instead of fake UI built from divs, believable names and
   numbers, plain specific copy. Banned: "elevate", "seamless", "unleash", "Oops", exclamation
   marks, lorem ipsum, "John Doe", "Acme".
10. **Fewer, stronger elements.** No decorative pills, status dots, section numbers, scroll cues,
    version stamps or uppercase micro-labels above every heading.

## 2. Where the skills disagree, and what Plotstead takes

| Question | What the skills say | Plotstead | Why |
|---|---|---|---|
| How much should it move? | Marketing skills (`gpt-taste`, `high-end-visual-design`, `stitch`) want scroll reveals, perpetual loops, magnetic buttons | Feedback only, no loops except the skeleton shimmer (DESIGN.md 8) | People keep it open all day. Motion that repeats becomes noise, and it costs battery on phones. |
| How much space? | Agency skills: `py-24` to `py-40` sections, "double your padding" | Density 6 in the app, airier on the landing page | Freelancers scan many tasks at once. Whitespace is for the marketing site. |
| Corner radius | `stitch` 2.5rem cards, `high-end` pills; `minimalist-ui` 8 to 12 px maximum | 4, 6, 8 and 12 px by role; no pills | Large radii waste space in dense lists and look like a consumer toy. |
| Font | All ban Inter as the default; most suggest Geist | Geist and Geist Mono, self-hosted | Already matches. Self-hosting keeps the no-outside-calls promise. |
| Serif headings | `minimalist-ui` suggests them; the others ban serif in software UI | None | It is software UI. |
| Heading case | Vercel guidelines: Title Case; the others: sentence case | Sentence case | Many languages have no title case, and translation is a goal. |
| Centred hero | Banned at high "variance" | Left-aligned hero with a real screenshot | Already matches. |
| Images | Generate images or use picsum placeholders | Real screenshots from the demo, made by `npm run screenshots` | A placeholder photo says nothing about a project tracker; the product itself is the picture. |
| Glass, grain, gradients | Optional effects in several skills | None | They add nothing a task list needs and hurt contrast. |

**Rule of thumb:** for the app, follow `minimalist-ui`, `redesign-existing-projects` and
`web-design-guidelines`. For the landing page, follow `design-taste-frontend`. Treat
`high-end-visual-design`, `gpt-taste`, `industrial-brutalist-ui` and the motion parts of
`stitch` as wrong for this product.

## 3. Good design for Plotstead specifically

Plotstead is a tool freelancers and small businesses open every working day, often on a phone
between jobs, and host themselves. For them good design means:

1. **Fast to scan.** A task's title, due date and status read in one glance. Chrome stays
   quiet, content is darkest on the page, and the accent only marks what can be clicked or is
   selected.
2. **Predictable.** Sidebar, list, board and side drawer, where someone coming from Trello or
   Asana expects them. Nothing moves unless the user made it move.
3. **Trustworthy.** Self-hosting asks people to trust us with their work. Careful copy, no
   tracking, honest "what works today" lists, and errors that say what to do all build that
   trust; flashy effects undermine it.
4. **Works everywhere.** Phone, keyboard, screen reader, dark mode, 200% text, long words in
   other languages. The phone gets one board column at a time and a bottom quick-add bar.
5. **Calm under failure.** Saves retry quietly, offline is explained in plain words, and a
   delete can be undone.
6. **Changeable in one place.** Every colour and size is a token in `src/theme/tokens.css` and
   every word is in `src/messages/en.json`, so a fork can rebrand without touching components.

## 4. How the product measures up today

Checked against the shared rules above (scan of `src/` and `src/messages/en.json`):

- **Meets them:** one accent (blue) with ink primary buttons; one zinc grey family; documented
  radii; Geist; Phosphor icons only; skeletons instead of spinners; designed empty and error
  states; contrast tested in CI; sentence case; no em-dashes, `...` or exclamation marks in the
  copy; no banned words; no `transition-all`, `h-screen`, disabled zoom or paste blocking; no
  uppercase micro-labels; the landing page uses real screenshots, a two-column feature list
  instead of three equal cards, and no logo wall.
- **Small gaps found, and what happened (2026-12-06, TEST-PLAN S63-01 and S63-02):**
  - **Fixed:** the command palette's search field had `outline-none` with no focus style of its
    own. It now shows the standard accent outline, drawn inside the field so the dialog's edge
    does not clip it.
  - **Not a gap:** the comment editor and the save-view dialog put the cursor in their field,
    which opens the keyboard on a phone. In both the person has just tapped Edit or Save view in
    order to type, so that is what they want; the guideline is about pages that grab focus
    unasked.
  - **Fixed:** "What works today" now lists working as a team and taking your data with you
    (eight features, so the two-column grid has no gap).
  - **Still open:** the landing page has no short video yet (DESIGN.md 12).

## 5. Checklist before any UI change

1. Does it use only tokens and `t()` strings (no raw colours, sizes or text)?
2. Is there a loading, empty and error state, and does each say what to do?
3. Does it work by keyboard with a visible focus ring, and by touch with 44 px targets?
4. Is the accent used only for interactive or selected things?
5. Is every animation feedback, under 220 ms, `transform`/`opacity` only, and gone under
   reduced motion?
6. Does it survive a long title, a long word in another language, 320 px width and 200% text?
7. Is the copy plain, sentence case, specific ("Create project", not "Submit"), with no
   exclamation marks?
8. Is there any box, pill, dot or label that could go without losing meaning? Remove it.
9. Light and dark both checked, and an axe run passes (`npx playwright test`).
