# 0005. UI and third parties share the REST API; zod is the contract source

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 8](../HLD.md#8-api)

## Context

A private interface for the UI drifts from the public one, and integrators end up with second-class access.

## Decision

The browser UI uses the same `/api/v1` REST API as everyone else. Request and response shapes are zod schemas in `src/shared`, which also validate forms and produce the OpenAPI document.

## Consequences

One contract, checked in one place; anything the UI can do, an integration can do.
