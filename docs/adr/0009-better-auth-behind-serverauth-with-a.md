# 0009. Better Auth behind `server/auth`, with a specified in-house fallback

- Status: Amended
- Date: 2026-10-14
- Details: [HLD 9](../HLD.md#9-authentication-and-authorization)

## Context

Writing authentication from scratch is risky; depending on a library ties the project to its fate.

## Decision

Use Better Auth, imported in exactly one module, after an M2 spike confirms its configuration (user-id type, hashing, email normalisation, session lookup). If it proves unsuitable, an in-house design (Argon2id, hashed opaque session tokens) fits behind the same interface.

**Amended at the spike (2026-11-10): the in-house design.** Better Auth's setup assumes an ORM adapter (Drizzle), which the project never adopted (ADR 0008 amended), and v0.1 needs only email and password for one owner. The in-house design is about 300 lines with no new dependency:

- **Passwords:** Node's own scrypt (N=2^15, r=8, p=3: about 32 MiB per hash, one of OWASP's scrypt settings) rather than Argon2id, which would need a native module. The cost is written into each hash (`scrypt$N$r$p$salt$hash`), so it can be raised without breaking stored passwords. An unknown email is checked against a decoy hash, so a wrong email takes as long as a wrong password.
- **Sessions:** 32 random bytes in an HttpOnly, SameSite=Lax, host-only cookie (Secure on HTTPS); the database keeps only the SHA-256 of the token. 30 days from the last use, moved forward at most once a day; maintenance removes ended sessions. Changing the password ends the person's other sessions.
- **User ids** are `uuid` like every other id; emails are `citext` and lower-cased on the way in.
- **Session lookup** (R28): one query joins the session, the user and the membership.
- **First-run setup** always needs a setup token (R12): `SETUP_TOKEN`, or one made at the first start, kept as a hash and printed once; `setup:token --rotate` makes a new one.

## Consequences

Sign-in can change library without touching services or screens. Choosing the in-house design means the project owns this code: OIDC, SAML and two-factor sign-in (later, HLD 12) would come from a library added behind the same `server/auth` interface, or written here.

## Where the code stands

Built in M2 step 3 (TEST-PLAN S58): `src/server/auth/` (password, tokens, cookies, setup token, accounts, the session authenticator), migration 0006, and the routes in `src/server/http/auth-routes.ts`.
