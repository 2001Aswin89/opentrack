# Changelog

Every release and what changed in it, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/). Until 1.0, the HTTP API under `/api/v1` and the export
format may still change between minor versions; each change is listed here.

A release's notes on GitHub are its section below (`scripts/release-notes.mjs`), so write them for
the people who run Plotstead. [docs/RELEASING.md](docs/RELEASING.md) has the steps.

## [Unreleased]

## [0.1.0] - not yet released

The first release: a project tracker for a small team, run on your own server.

### Added

- **Projects and tasks.** Projects with keys (`WEB-12`), a list and a board, statuses you edit
  and reorder, labels, priorities, due dates, repeating tasks, subtasks, Markdown descriptions,
  and a history of every change.
- **Finding and working through tasks.** Search (also by task key), filters, saved views per
  project, bulk actions in the list, a command palette, keyboard shortcuts, and Upcoming: what is
  due across every project.
- **Teams.** Sign-in with email and password; invite people with a single-use link; roles for
  owners, admins and members; assignees; comments on tasks.
- **Self-hosting.** A container image for amd64 and arm64, a Compose file with Postgres and
  optional automatic HTTPS (Caddy), migrations applied at start, health checks, and guides for a
  small server, your own computer and Render.
- **Your data.** Export the whole workspace as one versioned JSON file and import it into another
  instance; the online demo exports in the same format.
- **An online demo** that runs in the browser and keeps nothing on a server.

### Security

- Passwords hashed with scrypt; sessions in HttpOnly, SameSite cookies; first-run setup protected
  by a setup token; sign-in and export rate limits; a content security policy.
- Next.js 16.4.6, which fixes the cache, cookie and image-optimisation advisories that affect
  16.0 to 16.4.4.

[Unreleased]: https://github.com/2001Aswin89/plotstead/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/2001Aswin89/plotstead/releases/tag/v0.1.0
