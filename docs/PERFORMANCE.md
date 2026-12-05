# Performance

How fast the demo is with a large project, how that is measured, and the decisions taken (M1.5 step 7; TEST-PLAN S15). Budgets come from LLD-frontend section 10.

## Measuring

```
npm run test:perf
```

This builds the demo the way the end-to-end tests do and runs `e2e/performance.spec.ts` in Chromium, as the `performance` project in `playwright.config.ts`. It uses `?seed=large`: one project with 5,000 tasks, made in the browser and never saved. The CPU is slowed 4x through the DevTools protocol to stand in for a slower laptop. At full speed the numbers are roughly a quarter.

Each test attaches its numbers as annotations (add `--reporter=json` or open the HTML report to read them). Timing depends on the machine, so these tests are not part of `npx playwright test` or CI. Run them before and after work on the list, the board or the bundle.

Two traps found while measuring:

- **Playwright's waits cost the page time.** `expect()` builds accessibility snapshots while it polls, and role queries compute accessible names. Both run on the page's main thread. With 1,000 rows in a slowed page, a profile showed 20 to 45 seconds of this, which delayed the app and counted as its own long tasks. Timed steps therefore wait with `page.waitForFunction` and plain selectors. Numbers taken before this change were too high.
- **Look inside the bundle** with `OPENTRACK_DEMO=1 npx next analyze --output` (Turbopack's analyser). It writes to `dist-demo/diagnostics/analyze`; serve that folder to browse it. For exact per-package sizes, a one-off build with `productionBrowserSourceMaps` and the source maps is more precise, because the analyser compresses each module on its own.

## Budgets and results

Measured on the development laptop, CPU slowed 4x, Chromium.

| Measure | Budget | Result |
|---|---|---|
| List ready: first row of the 5,000-task project shown after loading the page | 2.5 s | 1.7 s |
| Task drawer open, from the click to the title shown | 1.0 s | 0.43 s |
| Board ready | 1.5 s | 0.83 s |
| Longest main-thread task while scrolling until 1,000 rows are loaded | 200 ms | 167 ms |
| Slowest key press while typing a search, from the key to the next paint (Event Timing, as in INP) | 200 ms | 80 ms |
| Longest task when the search results replace 1,000 loaded rows | 500 ms | 380 ms |
| JavaScript on the demo's list page, gzip | 330 KB | 307 KB |

## What changed

In the order the measurements led to it. The first runs showed the list at 4.8 s, the drawer at 1.8 s, 400 KB of JavaScript, a 220 ms task for every page of rows loaded while scrolling, and 843 ms plus 474 ms when a search replaced 1,000 rows. Those first numbers include the waiting cost described above.

1. **React Compiler** (`reactCompiler: true`): automatic memoisation. The `react-hooks` lint checks the code follows its rules; one hook did not in a way the lint cannot see (the second bug below).
2. **Row menus mount when used.** Status, priority and assignee show a plain button that looks the same and becomes the real menu on the first press (`lazy` on `MenuField`). One priority control per row instead of a wide and a narrow copy.
3. **Date formatters are made once** per locale and options (`src/lib/format.ts`).
4. **The due date in a row is a light button** that becomes the date field when clicked or activated from the keyboard (`DueDateField lazy`). Date fields and their clear buttons cost more than the rest of a row together.
5. **Rows re-render only when their own data changes** (`TaskRow` is memoised with a comparator). New pages and new list state (a search, an opened task) reach the rows through `useDeferredValue`, a render React can pause for typing and scrolling. The first rows show at once.
6. **The first page per group is 25 rows**, then pages of 50. The first page is all that shows before scrolling, and its size decides how soon a long list appears.
7. **List groups are ARIA tables of `div` rows, not `<table>`.** Table rows cannot have `content-visibility`, so appending a page to a long `<table>` laid out and painted all of it again: about 70 ms of layout, 115 ms of paint and pre-paint and 45 ms of compositing per page, almost none of it script. As `div` rows, rows off screen skip layout and paint. In an A/B run the longest scrolling task went from 409 ms to 187 ms. Roles, names, widths and the responsive columns are unchanged.
8. **zod/mini instead of zod** (`import * as z from "zod/mini"`, enforced by lint): 400 KB to 328 KB. Its objects never generate code at run time, so the demo's content security policy needs no `eval` and no `jitless` setting.
9. **Screens load when opened**: the board (with dnd-kit), Settings, project settings and the component gallery (`next/dynamic`): 328 KB to 310 KB.
10. **The command palette loads when first opened** (M1.5 step 9): 310 KB to 307 KB. A component loaded with `next/dynamic` gets its own Suspense boundary only when it has a `loading` option (or `ssr: false`); without one, loading it suspends the nearest boundary above, which hid the page and lost focus.

Two bugs were found on the way:

- **Typed search text could be lost** on a slow device: several updates could be on their way before the first came back through the address, and an older one reset the field (S15-04, `search-field.tsx`).
- **The React Compiler and external stores.** `useCommandState` subscribed with `useSyncExternalStore` but read the answer beside it, so the compiler memoised a stale answer and the top bar's New task and search buttons never appeared. The rule: a hook that reads an external store renders from the value `useSyncExternalStore` returns. Unit tests do not run the compiler; the end-to-end tests, which use the production build, found it.

## Decisions

**No virtualisation for now.** With rows that skip layout and paint off screen, scrolling until 1,000 rows are loaded stays within the 200 ms budget. What remains is React removing many rows at once (about 380 ms for 1,000 loaded rows when a search replaces them). Virtualisation (TanStack Virtual) would bound that too, but it changes moving between rows with the keyboard, finding text with Ctrl+F (only rendered rows can be found) and the row counts screen readers announce. Revisit when people often load more than about 1,000 rows, or if the M2 list with a real server measures worse.

**The JavaScript budget is 330 KB for the demo.** LLD-frontend section 10 set 200 KB gzip for the list route. The demo's list page loads 310 KB:

| Part | KB gzip |
|---|---|
| Next.js and React | 130 |
| Radix primitives | 28 |
| Phosphor icons (each icon carries all six weights) | 28 |
| Task features (list, drawer, fields) | 23 |
| zod/mini | 22 |
| TanStack Query | 11 |
| Everything else (app shell, project screens, data store and sample data, Floating UI, tailwind-merge) | about 68 |

The demo also carries what the real app keeps on the server: the data store and the sample data. The 330 KB budget guards against growth. The real app's list route gets its own measurement and budget in M2. Known next saving: icons with one weight (about 20 KB). The breakdown above was taken at 310 KB, before the palette moved out (step 9).

**4x slowdown** stands for a slower laptop or a phone. The same tests at full speed are not used as budgets, because a development machine says little about the people using the app.
