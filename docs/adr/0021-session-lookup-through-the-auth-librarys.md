# 0021. Session lookup through the auth library's API plus one membership query

- Status: Pending
- Date: 2026-10-14
- Details: [LLD-backend 5.2](../LLD-backend.md#52-workspace-resolution-and-context)

## Context

Every request needs the person and their role; reading the auth library's tables directly couples the code to its storage.

## Decision

Ask the library for the session, then load the workspace status and membership in one query.

## Consequences

Role changes and suspension apply on the next request.

## Where the code stands

Waits for sign-in (ADR 0009).
