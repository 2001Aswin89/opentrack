# 0004. `single` and `multi` deployment modes

- Status: Accepted, not built yet
- Date: 2026-10-14
- Details: [HLD 7.1](../HLD.md#71-modes)

## Context

Most installations serve one team; hosting providers serve many from one installation.

## Decision

A `DEPLOYMENT_MODE` setting: `single` (the default, one workspace, closed sign-up) or `multi` (workspaces resolved from the request host).

## Consequences

The same code serves both; `multi` is not supported until row-level security and the isolation tests are in place (M5).

## Where the code stands

Until sign-in exists, a single-user stand-in finds or creates the one workspace (`src/server/tenancy/single-user.ts`); the setting itself does not exist yet.
