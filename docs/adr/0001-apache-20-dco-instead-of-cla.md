# 0001. Apache 2.0; DCO instead of CLA; no permission mechanism for SaaS use

- Status: Accepted, partly built
- Date: 2026-10-14
- Details: [HLD 16](../HLD.md#16-build-release-and-governance)

## Context

The project must stay free to self-host, fork and offer as a service, and contributing must be easy. A CLA puts off contributors; a copyleft licence such as AGPL puts off the small businesses and hosts who would run it.

## Decision

OpenTrack is licensed under Apache 2.0, which also grants a patent licence. Contributors sign off their commits under the Developer Certificate of Origin instead of signing a CLA. There is no mechanism that asks permission before running OpenTrack as a service.

## Consequences

Anyone, including competitors, may host OpenTrack commercially. The licence grants no trademark rights, so the name and logo need their own policy.

## Where the code stands

The licence and the sign-off rule (CONTRIBUTING.md) are in place; a CI check that every commit is signed off is not set up yet.
