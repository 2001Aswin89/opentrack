# 0014. RLS policies written in M2, enabled at M5 with a non-superuser role

- Status: Accepted, partly built
- Date: 2026-10-14
- Details: [LLD-backend 3.3](../LLD-backend.md#33-row-level-security-authored-in-m2-enabled-at-m5-r5)

## Context

Row-level security is a strong second layer for many tenants, but costs effort and testing that one-workspace installations do not need yet.

## Decision

Policies keyed on `app.workspace_id` are written with the schema and enabled at M5, with a non-superuser application role and the tenant-isolation test matrix.

## Consequences

Single-workspace installations rely on the data layer's scoping until then; enabling the policies is one migration.

## Where the code stands

The policies are written (`migrations/rls/`) and not applied.
