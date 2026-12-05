# 0002. Modular monolith on Next.js; Postgres as the only required service

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 4.1](../HLD.md#41-style), [HLD 5](../HLD.md#5-technology-choices)

## Context

Self-hosters pay for every service they have to run, and a small project cannot maintain many deployables.

## Decision

One Next.js application with strict internal module boundaries, and one Postgres database. No Redis, queue or search service is required.

## Consequences

One container and one database run on a 1 GB server. Scaling out means more identical app containers; boundaries are kept by import rules and tests rather than by the network.
