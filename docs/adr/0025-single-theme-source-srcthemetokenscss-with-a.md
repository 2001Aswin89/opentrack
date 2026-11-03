# 0025. Single theme source (`src/theme/tokens.css`) with a runtime `THEME_FILE` override

- Status: Accepted, partly built
- Date: 2026-10-14
- Details: [DESIGN.md 0](../DESIGN.md#0-how-to-change-the-look-one-place)

## Context

Design values scattered through components make a rebrand or a host's theme a hunt through the code.

## Decision

Every design value lives in `src/theme/tokens.css`; a lint fails on colours or Tailwind palette classes anywhere else. An operator may override the tokens at runtime with `THEME_FILE`.

## Consequences

The look changes in one file.

## Where the code stands

The tokens file and its lint are in place; the `THEME_FILE` override is not built yet.
