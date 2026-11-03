# Architecture decision records

One short record per decision: what was decided, why, and whether the code has it yet. The
details live in the design documents each record links to; the list itself is
[HLD section 17](../HLD.md#17-architecture-decision-records). A new infrastructure dependency
or cross-cutting mechanism needs a record first (the complexity budget, HLD 16).

To add one: copy [the template](template.md) to the next number, add a row to HLD section 17
and below, and open a pull request; `npm test` checks they agree.

Statuses: **Accepted** (decided and built), **Accepted, partly built**, **Accepted, not built
yet**, **Amended** (decided, then changed; the record says how), **Pending** (not decided),
**Superseded** (replaced by a later record).

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-apache-20-dco-instead-of-cla.md) | Apache 2.0; DCO instead of CLA; no permission mechanism for SaaS use | Accepted, partly built |
| [0002](0002-modular-monolith-on-nextjs-postgres-as.md) | Modular monolith on Next.js; Postgres as the only required service | Accepted |
| [0003](0003-shared-schema-multi-tenancy-with-workspaceid.md) | Shared-schema multi-tenancy with `workspace_id` | Accepted |
| [0004](0004-single-and-multi-deployment-modes.md) | `single` and `multi` deployment modes | Accepted, not built yet |
| [0005](0005-ui-and-third-parties-share-the.md) | UI and third parties share the REST API; zod is the contract source | Accepted |
| [0006](0006-repository-adapter-seam-for-frontend-first-development.md) | Repository adapter seam for frontend-first development | Accepted |
| [0007](0007-fractional-indexing-for-ordering.md) | Fractional indexing for ordering | Accepted |
| [0008](0008-drizzle-forward-only-sql-migrations-at-boot.md) | Drizzle; forward-only SQL migrations at boot with an advisory lock over a direct connection | Amended |
| [0009](0009-better-auth-behind-serverauth-with-a.md) | Better Auth behind `server/auth`, with a specified in-house fallback | Pending |
| [0010](0010-postgres-for-search-and-later-pubsub.md) | Postgres for search and (later) pub/sub; Redis and Elasticsearch only as optional adapters | Accepted |
| [0011](0011-npm-as-the-package-manager.md) | npm as the package manager | Accepted |
| [0012](0012-composite-workspaceid-id-primary-keys-every.md) | Composite `(workspace_id, id)` primary keys; every query leads with `workspace_id` | Accepted |
| [0013](0013-text-only-optimistic-locking-textversion-other-task.md) | Text-only optimistic locking (`text_version`); other task fields last-write-wins | Accepted |
| [0014](0014-rls-policies-written-in-m2-enabled.md) | RLS policies written in M2, enabled at M5 with a non-superuser role | Accepted, partly built |
| [0015](0015-shared-domain-rules-in-srcshareddomain.md) | Shared domain rules in `src/shared/domain` | Accepted |
| [0016](0016-identity-model-for-multi-mode.md) | Identity model for multi mode - **pending, required before M5** | Pending |
| [0017](0017-contributor-database-workflow-testdatabaseurl-docker-optional.md) | Contributor database workflow (`TEST_DATABASE_URL`; Docker optional) | Accepted |
| [0018](0018-global-lock-order-with-per-column-advisory.md) | Global lock order with per-column advisory locks | Accepted |
| [0019](0019-maintenance-runner-with-transaction-scoped-advisory-lock.md) | Maintenance runner with transaction-scoped advisory lock instead of a job queue for v0.1 | Accepted |
| [0020](0020-navigation-adapter-and-static-demo-build.md) | Navigation adapter and static demo build (hash routing) | Accepted |
| [0021](0021-session-lookup-through-the-auth-librarys.md) | Session lookup through the auth library's API plus one membership query | Pending |
| [0022](0022-invite-by-link-team-onboarding-without-email.md) | Invite-by-link team onboarding without email | Accepted, not built yet |
| [0023](0023-design-system-in-designmd-ink-primary.md) | Design system in DESIGN.md: ink primary buttons, single accent, category palette stored by name | Accepted |
| [0024](0024-geist-fonts-self-hosted-and-phosphor-icons.md) | Geist fonts self-hosted and Phosphor icons | Accepted |
| [0025](0025-single-theme-source-srcthemetokenscss-with-a.md) | Single theme source (`src/theme/tokens.css`) with a runtime `THEME_FILE` override | Accepted, partly built |
| [0026](0026-solid-through-interfaces-and-a-plain-function.md) | SOLID through interfaces and a plain-function composition root; no DI framework | Accepted |
| [0027](0027-own-shadcn-style-components-on-radix-primitives.md) | Own shadcn-style components on Radix primitives; no shadcn CLI | Accepted |
