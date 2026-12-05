# 0011. npm as the package manager

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 5](../HLD.md#5-technology-choices)

## Context

Every extra tool is a step contributors must install and learn.

## Decision

npm, which comes with Node.js, with a committed `package-lock.json`.

## Consequences

No extra setup for contributors; install speed is not a priority.
