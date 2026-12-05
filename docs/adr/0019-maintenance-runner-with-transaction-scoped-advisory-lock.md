# 0019. Maintenance runner with transaction-scoped advisory lock instead of a job queue for v0.1

- Status: Accepted
- Date: 2026-10-14
- Details: [LLD-backend 8](../LLD-backend.md#8-maintenance-runner-v01-and-job-queue-later)

## Context

Purges, retention and re-keying need to run regularly, but a job queue is one more thing to run and learn.

## Decision

Each app container ticks on an interval; a run takes a transaction-scoped advisory lock, so only one container does the work. `maintenance:run` on the command line serves cron instead.

## Consequences

No extra service; a real queue (pg-boss) only when work needs retries or scheduling the runner cannot give.
