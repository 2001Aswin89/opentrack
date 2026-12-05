# 0003. Shared-schema multi-tenancy with `workspace_id`

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 7.2](../HLD.md#72-isolation-shared-database-shared-schema-workspace_id-column)

## Context

One installation may hold one workspace (self-hosted) or many (a hosting provider). Schema-per-tenant and database-per-tenant are costly to migrate and operate.

## Decision

All workspaces share one schema; every tenant row carries `workspace_id`.

## Consequences

Isolation depends on every query filtering by workspace: the data layer enforces it now (ADR 0012), and row-level security adds a second layer at M5 (ADR 0014).
