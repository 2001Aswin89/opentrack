# 0013. Text-only optimistic locking (`text_version`); other task fields last-write-wins

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 6](../HLD.md#6-data-architecture), [LLD-backend 4.4](../LLD-backend.md#44-task-service)

## Context

Locking whole tasks makes every drag conflict with any open edit; locking nothing loses typed text.

## Decision

Only a task's title and description carry a version, checked on save; other fields (status, position, priority, dates) are last-write-wins.

## Consequences

Dragging never conflicts with editing; two people typing in the same description get a clear conflict instead of a silent overwrite.
