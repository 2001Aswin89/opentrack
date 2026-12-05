# Governance

> **Draft for the project founder to confirm.** It describes how the project is meant to run
> once it has more than one maintainer (PLAN.md M4). Until it is confirmed, the founder decides.

OpenTrack aims to outlive any one person (HLD goal G7). This document says who decides what, how
people join and leave, and how releases happen.

## Roles

- **Users** run OpenTrack and report what works and what does not.
- **Contributors** send issues, pull requests, reviews, documentation or designs. Anyone can be
  one; the [contribution guide](CONTRIBUTING.md) says how.
- **Maintainers** review and merge pull requests, triage issues, publish releases and look after
  the community. They are listed in [MAINTAINERS.md](MAINTAINERS.md).
- **The founder** started the project and holds the name and logo for the project
  ([name and logo policy](TRADEMARKS.md)) until they move to a neutral organisation.

## How decisions are made

- **Everyday changes** are decided in pull requests. A pull request merges when CI passes and a
  maintainer other than its author approves it (while there is a single maintainer, that
  maintainer merges after CI passes).
- **Design decisions** that add an infrastructure dependency or a cross-cutting mechanism need a
  [decision record](docs/adr/README.md) in the same pull request, and the approval of two
  maintainers.
- **Disagreements** are settled by discussion first. When that does not settle it, the
  maintainers vote; a simple majority decides, and the founder breaks a tie.
- Decisions are made in public (issues, pull requests, discussions), except security and Code of
  Conduct matters, which are handled privately.

## Becoming a maintainer

A contributor whose work over a few months shows good judgement, care for users and respect for
others can be invited, or can ask. The existing maintainers decide by consensus, and the new
maintainer is added to MAINTAINERS.md in a pull request.

## Stepping down and inactivity

Maintainers can step down at any time by saying so; they move to an "Emeritus" list in
MAINTAINERS.md. A maintainer inactive for six months is asked whether they want to stay, and is
moved to the list if there is no answer within a month. A maintainer may be removed for breaking
the [Code of Conduct](CODE_OF_CONDUCT.md), by a decision of the other maintainers.

## Releases

Releases follow semantic versioning (`0.x` until the data model and API settle). Any maintainer
may tag a release once CI, the release check and the scans pass on `main`; the release notes say
whether its migrations need downtime. Security fixes follow the [security policy](SECURITY.md).

## Changing this document

Changes to this document are made in a pull request that stays open for at least one week and is
approved by a majority of the maintainers.
