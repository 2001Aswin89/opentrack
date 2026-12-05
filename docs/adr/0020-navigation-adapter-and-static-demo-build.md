# 0020. Navigation adapter and static demo build (hash routing)

- Status: Accepted
- Date: 2026-10-14
- Details: [LLD-frontend 2.1](../LLD-frontend.md#21-demo-build-and-routing-r20)

## Context

The demo must run on any static host, which cannot serve client-side paths; the real app wants normal paths.

## Decision

Screens navigate through an adapter: the static demo uses `#` routes, the server app uses paths under `/app` with the History API.

## Consequences

One set of screens, two builds; old `/app#/…` links still work on the server.
