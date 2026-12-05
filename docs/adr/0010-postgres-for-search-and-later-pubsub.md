# 0010. Postgres for search and (later) pub/sub; Redis and Elasticsearch only as optional adapters

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 5](../HLD.md#5-technology-choices), [LLD-backend 7](../LLD-backend.md#7-search-design)

## Context

Search and live updates usually pull in extra services that self-hosters must run.

## Decision

Search uses Postgres full-text search (`simple` configuration) and trigram indexes; live updates, when they come, use Postgres `LISTEN`/`NOTIFY`. Other engines may only arrive as optional adapters.

## Consequences

Search is language-agnostic and good enough for one team's tasks, with no extra service.
