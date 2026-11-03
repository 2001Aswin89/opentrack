# 0007. Fractional indexing for ordering

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 6](../HLD.md#6-data-architecture)

## Context

Reordering by integer positions rewrites many rows per move and conflicts under concurrent drags.

## Decision

Board order uses `fractional-indexing` string keys within a status column, so a move updates one row.

## Consequences

Keys can grow long after many moves between the same neighbours; the maintenance runner re-keys such columns.
