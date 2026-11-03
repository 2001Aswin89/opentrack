# 0012. Composite `(workspace_id, id)` primary keys; every query leads with `workspace_id`

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 6](../HLD.md#6-data-architecture), [LLD-backend 3.2](../LLD-backend.md#32-schema-sql-is-the-source-of-truth)

## Context

With shared-schema tenancy, one missed filter leaks data, and a single-column key lets a row reference another tenant's row.

## Decision

Every tenant table's primary key, foreign keys and unique constraints lead with `workspace_id`, and every query filters on it first.

## Consequences

Cross-tenant references are impossible in the schema, indexes serve the tenant filter, and tables can later be partitioned by tenant. A query-plan test checks that no read scans a tenant table in full.
