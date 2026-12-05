# 0017. Contributor database workflow (`TEST_DATABASE_URL`; Docker optional)

- Status: Accepted
- Date: 2026-10-14
- Details: [LLD-backend 10.4](../LLD-backend.md#104-local-development-and-contributor-workflow-r7)

## Context

Requiring Docker shuts out contributors whose machines cannot run it; requiring a local Postgres install shuts out others.

## Decision

Integration tests use any Postgres named by `TEST_DATABASE_URL` and make their own throwaway databases; `npm run db:up` starts one with Docker for those who have it. UI work needs no database at all.

## Consequences

Several ways to get a database; CI uses a Postgres service.
