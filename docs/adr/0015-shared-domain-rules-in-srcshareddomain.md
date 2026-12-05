# 0015. Shared domain rules in `src/shared/domain`

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 4.2](../HLD.md#42-layers-and-rules)

## Context

The browser store (demo) and the server must follow the same rules, or the demo misleads.

## Decision

Business rules (ordering, subtask depth, completion, text-version checks) live once, as pure functions in `src/shared/domain`, used by both.

## Consequences

One place to change a rule; the conformance suite checks both stores agree.
