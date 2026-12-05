<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## OpenTrack project rules

Read before changing code:

- `PLAN.md` (scope and milestones), `docs/HLD.md` (decisions), `docs/LLD-backend.md`, `docs/LLD-frontend.md`, `docs/DESIGN.md` (design system and copy style), `docs/TEST-PLAN.md` (scenarios per step).
- **Nothing hardcoded** (HLD 4.4): design values only in `src/theme/tokens.css`; user-visible text only in `src/messages/en.json` via `t()`; settings only via `src/server/config`; validation limits in `src/shared` schemas; business defaults as data in `src/shared`.
- **Modular and SOLID**: small single-purpose modules, small interfaces, dependencies passed in, extend by adding implementations.
- UI uses token classes (`bg-surface`, `text-fg-muted`, `rounded-card`, `shadow-2`); Tailwind's default palette is removed on purpose. Icons: `@phosphor-icons/react`.
- **Testing (docs/TEST-PLAN.md):** a step's scenario list is written before it is built; every scenario gets a test named with its ID (`S4-07 …`); a step is done only when all its scenarios and all earlier tests pass.
- Before finishing, run `npm run check`, `npm run build`, `npm run build:demo` and `npx playwright test`.
