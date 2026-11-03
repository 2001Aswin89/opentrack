# 0027. Own shadcn-style components on Radix primitives; no shadcn CLI

- Status: Accepted
- Date: 2026-10-14
- Details: [HLD 5](../HLD.md#5-technology-choices)

## Context

A UI kit as a dependency locks in its look and release cycle; the shadcn CLI rewrites the theme source.

## Decision

Components in `src/components/ui` are our own code, in the shadcn style, built on Radix primitives (`radix-ui`) for behaviour and accessibility.

## Consequences

We own and restyle every component; Radix handles focus, keyboard and ARIA.
