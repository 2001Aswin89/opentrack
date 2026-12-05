# 0021. Session lookup through the auth library's API plus one membership query

- Status: Amended
- Date: 2026-10-14
- Details: [LLD-backend 5.2](../LLD-backend.md#52-workspace-resolution-and-context)

## Context

Every request needs the person and their role; reading the auth library's tables directly couples the code to its storage.

## Decision

Ask the library for the session, then load the workspace status and membership in one query.

**Amended with sign-in (2026-11-10):** sign-in is in-house (ADR 0009), so there is no library to ask. One query finds the session by its token's hash, with the person, their membership and the workspace's status, and only `src/server/auth/accounts.ts` reads those tables.

## Consequences

Role changes and suspension apply on the next request.

## Where the code stands

Built: `findSession` in `src/server/auth/accounts.ts`, used by `sessionAuthenticator` (TEST-PLAN S58-05, S58-06).
