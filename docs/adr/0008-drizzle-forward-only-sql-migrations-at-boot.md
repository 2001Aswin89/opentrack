# 0008. Drizzle; forward-only SQL migrations at boot with an advisory lock over a direct connection

- Status: Amended
- Date: 2026-10-14
- Details: [LLD-backend 3.5](../LLD-backend.md#35-migrations)

## Context

Migrations run on people's own servers at start, possibly from several containers at once, and must never run twice or half-way.

## Decision

Migrations are forward-only SQL files applied at boot under an advisory lock, over a direct (not pooled) connection; a lint blocks unreviewed destructive statements.

## Consequences

Upgrades need a backup first; rolling back means restoring it.

## Where the code stands

Amended in M2 step 2: Drizzle and drizzle-kit were not adopted. Migrations are hand-written SQL in `migrations/` with a checksum per file, and queries use `pg` with parameters; the shared zod schemas already define every shape. Revisit if hand-written queries become a burden.
