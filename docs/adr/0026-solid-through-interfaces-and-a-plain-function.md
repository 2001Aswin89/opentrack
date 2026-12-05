# 0026. SOLID through interfaces and a plain-function composition root; no DI framework

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 4.4](../HLD.md#44-engineering-principles-modular-solid-nothing-hardcoded), [LLD-backend 1.3](../LLD-backend.md#13-composition-root-and-dependency-injection)

## Context

Services need replaceable dependencies (database, clock, ids) for tests, but a DI framework adds magic contributors must learn.

## Decision

Small interfaces, and one composition root (`src/server/composition.ts`) that passes dependencies in as plain parameters.

## Consequences

Tests substitute dependencies directly; wiring is ordinary code anyone can read.
