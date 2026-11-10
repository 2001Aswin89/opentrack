# 0022. Invite-by-link team onboarding without email

- Status: Accepted
- Date: 2026-10-14
- Details: [LLD-backend 4.9](../LLD-backend.md#49-members-and-invitations-m25)

## Context

Setting up email delivery is a hurdle for self-hosters, and a missing mail server should not block adding a teammate.

## Decision

Owners and admins create single-use, expiring invite links with a role; the token is stored hashed; the link is shared however the team likes.

## Consequences

No mail server needed; links must be treated like passwords until used.

## Where the code stands

Built in M2.5 (TEST-PLAN S61): `src/server/auth/invitations.ts` (links, kept as SHA-256 hashes; `INVITE_TTL_HOURS`, default a week), `src/server/services/member.service.ts`, the routes in `src/server/http/team-routes.ts`, Settings, Members and the join page `/invite/<token>`.
