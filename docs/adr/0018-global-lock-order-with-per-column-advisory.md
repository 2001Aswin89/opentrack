# 0018. Global lock order with per-column advisory locks

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 6](../HLD.md#6-data-architecture), [LLD-backend 4.4](../LLD-backend.md#44-task-service)

## Context

Concurrent moves between columns deadlock when transactions take locks in different orders.

## Decision

Moves lock in one global order: the project row, then column advisory locks in ascending order, then task rows.

## Consequences

No deadlocks by construction; concurrency tests run moves in both directions at once.
