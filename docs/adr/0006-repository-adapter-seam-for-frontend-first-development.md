# 0006. Repository adapter seam for frontend-first development

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 10](../HLD.md#10-frontend), [LLD-frontend 3.1](../LLD-frontend.md#31-repository-interfaces)

## Context

The whole UI was to be built and shown to testers before a backend existed, and later run against the real server unchanged.

## Decision

Screens depend on small repository interfaces, with two implementations: the browser store for the demo and an HTTP repository for the server. One conformance suite runs against both.

## Consequences

The static demo and the real app share every screen; a behaviour difference between the two shows up as a failing conformance test.
