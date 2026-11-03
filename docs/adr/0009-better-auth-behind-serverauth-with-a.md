# 0009. Better Auth behind `server/auth`, with a specified in-house fallback

- Status: Pending
- Date: 2026-10-14
- Details: [HLD 9](../HLD.md#9-authentication-and-authorization)

## Context

Writing authentication from scratch is risky; depending on a library ties the project to its fate.

## Decision

Use Better Auth, imported in exactly one module, after an M2 spike confirms its configuration (user-id type, hashing, email normalisation, session lookup). If it proves unsuitable, an in-house design (Argon2id, hashed opaque session tokens) fits behind the same interface.

## Consequences

Sign-in can change library without touching services or screens.

## Where the code stands

Sign-in is not built yet; the spike decides this record.
