# 0016. Identity model for multi mode - **pending, required before M5**

- Status: Pending
- Date: 2026-10-14
- Details: [HLD 7.3](../HLD.md#73-decisions-required-before-m5)

## Context

With many workspaces in one installation, a person is either one global user with memberships, or a separate user per workspace.

## Decision

Not decided. Global users are simpler but can reveal that an email has an account elsewhere; per-workspace users isolate better but need one account per workspace.

## Consequences

Required before M5 (multi mode).
