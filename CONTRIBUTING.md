# Contributing to OpenTrack

Thank you for helping. This guide covers how to set up the project, the rules every change follows, and how to submit it.

## Set up

Requires Node.js 22 (see `.nvmrc`).

```bash
npm install
npm run dev
```

UI work needs nothing else. Backend work (from milestone M2) also needs PostgreSQL 15 or newer; see `docs/LLD-backend.md` section 10.4.

## Checks

Run all checks before opening a pull request:

```bash
npm run check
```

That runs formatting, lint (including the design-token check), type checking and unit tests. CI runs the same checks plus a production build.

## Rules every change follows

These come from [`docs/HLD.md`](docs/HLD.md) section 4.4 and [`docs/DESIGN.md`](docs/DESIGN.md).

1. **Nothing hardcoded.** Each kind of value has one home:
   - colours and other design values: `src/theme/tokens.css` only;
   - user-visible text: `src/messages/en.json`, used through `t()`;
   - settings: `src/server/config` (never `process.env` elsewhere);
   - validation limits: the zod schemas in `src/shared`;
   - business defaults (statuses, templates, palette names): data files in `src/shared`.
2. **Modular and SOLID.** Small modules with one job, small interfaces, dependencies passed in rather than imported globally, and new behaviour added as new implementations rather than edits to callers.
3. **Design system.** Use the components in `src/components/ui` and the token classes (`bg-surface`, `text-fg-muted`, ...). Icons come from Phosphor. Copy is sentence case and follows `docs/DESIGN.md` section 10.
4. **Accessibility.** Keyboard access, visible focus, labels on every control, and WCAG AA contrast (the token tests enforce contrast).
5. **Tests.** New logic comes with unit tests; bug fixes come with a test that fails without the fix.

## Branches

OpenTrack uses **feature branches**. `main` is always releasable; nobody commits to it directly.

1. Start every change from an up-to-date `main`:

   ```bash
   git switch main
   git pull
   git switch -c feat/label-picker
   ```

2. Name the branch `<type>/<short-description>` in lowercase with hyphens. Types match the commit types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`. Examples: `feat/m1-board-view`, `fix/key-taken-message`, `docs/self-hosting-guide`.
3. Keep one feature or fix per branch, and keep it short-lived (days, not weeks). Bring in new work from `main` with `git rebase main` while the branch is private, or `git merge main` once others have pulled it.
4. Push the branch and open a pull request into `main`. It merges only when CI passes (and, once there are co-maintainers, after one approval).
5. Pull requests are **squash-merged**, so each feature lands on `main` as one commit with a Conventional Commit title. Delete the branch after merging.

## Sign your commits (DCO)

OpenTrack uses the [Developer Certificate of Origin](https://developercertificate.org/) instead of a CLA. Sign every commit to confirm you have the right to contribute it under the project's licence:

```bash
git commit -s -m "feat: add label picker"
```

This adds a `Signed-off-by: Your Name <you@example.com>` line. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).

## Pull requests

- Keep each pull request focused on one change.
- Describe what changed and why; link the related issue.
- If you made a design decision, record it as an ADR in `docs/adr/` (copy [the template](docs/adr/template.md)) or update the relevant design document in the same pull request. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) shows where things are.
- Screenshots for UI changes, in light and dark themes.

## Code of conduct and governance

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). How decisions are made and how to become a maintainer: [GOVERNANCE.md](GOVERNANCE.md). Using the project's name and logo, for example in a fork: [TRADEMARKS.md](TRADEMARKS.md).
