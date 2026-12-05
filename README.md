# Plotstead

Free, self-hosted project tracking for freelancers and small businesses.

> **Status: preview.** The whole interface works as a demo in your browser, with sample projects; nothing you type leaves your computer. It also runs on your own server with Postgres, with sign-in and a team: invite people with a link, give them a role, assign them tasks. The plan and the design are public in [`PLAN.md`](PLAN.md) and [`docs/`](docs/).

## Run it on your own server

```bash
git clone https://github.com/2001Aswin89/plotstead.git
cd plotstead/docker
cp .env.example .env           # set POSTGRES_PASSWORD
docker compose up -d --build   # then open http://localhost:3000/app
```

The first visit asks for the setup token the app prints in its log (`docker compose logs app`),
then you make your account. It opens to your own computer only until you give it a domain with
HTTPS. Step by step:
[on a 1 GB server](docker/guides/vps.md), [on your own computer](docker/guides/own-computer.md)
or [on Render](docker/guides/render.md), with no command line.
[`docker/README.md`](docker/README.md) covers your own domain with HTTPS, backups, moving data with
an export (the demo can download one too), upgrades and every setting.

## Why Plotstead

- **Free and open source** under the Apache 2.0 licence. Anyone may run it, change it and offer it to others.
- **Your data stays with you.** It runs on your own server, or on your own computer; nothing is sent anywhere else.
- **Small and simple.** One container and a Postgres database, sized to run on the cheapest servers.
- **Built for real work.** Projects, tasks, list and board views, labels and comments, and invite links and roles for small teams.

## Documentation

| Document | What it covers |
|---|---|
| [`PLAN.md`](PLAN.md) | Scope, milestones and decisions |
| [`docs/HLD.md`](docs/HLD.md) | Architecture decisions |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | A map of the code for contributors |
| [`docs/adr/`](docs/adr/README.md) | One record per architecture decision |
| [`docs/LLD-backend.md`](docs/LLD-backend.md) | Data model, API, services, operations |
| [`docs/LLD-frontend.md`](docs/LLD-frontend.md) | Screens, state, drag and drop |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Design system: colours, type, components, writing style |
| [`docs/TEST-PLAN.md`](docs/TEST-PLAN.md) | Test scenarios for every step |
| [`docs/MANUAL-TESTING.md`](docs/MANUAL-TESTING.md) | Step-by-step plan for testing by hand |
| [`CHANGELOG.md`](CHANGELOG.md) | What changed in each release |
| [`docs/RELEASING.md`](docs/RELEASING.md) | Making a release |
| [`docs/PUBLISHING.md`](docs/PUBLISHING.md) | Publishing the demo site, screenshots and brand files |
| [`docker/README.md`](docker/README.md) | Self-hosting: install, HTTPS, backups, export and import, upgrades, settings |
| [`docs/api/openapi.json`](docs/api/openapi.json) | The HTTP API (OpenAPI 3.1), also served at `/api/v1/openapi.json` |
| [`GOVERNANCE.md`](GOVERNANCE.md) | How the project is run and decided (draft) |
| [`TRADEMARKS.md`](TRADEMARKS.md) | What you may do with the name and logo (draft) |

## Changing the look

Every colour and design value lives in one file, [`src/theme/tokens.css`](src/theme/tokens.css). Change a value there and it applies everywhere. Self-hosters will also be able to override values without rebuilding (see [`docs/DESIGN.md`](docs/DESIGN.md) section 0).

## Development

Requires Node.js 22.

```bash
npm install
npm run dev
```

The app needs Postgres (`npm run db:up` starts one with Docker; set `DATABASE_URL` and run `npm run db:migrate`), then open http://localhost:3000. `npm run dev:demo` runs the demo without a database. Other scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:int` (Postgres), `npm run cli -- --help` (admin commands), and `npm run check` to run all checks.

The demo site (a landing page and the demo, all static) builds with `npm run build:demo` into `dist-demo`; serve it with `npm run serve:demo` and open http://localhost:4173. End-to-end tests: `npx playwright test`. Publishing it: [`docs/PUBLISHING.md`](docs/PUBLISHING.md).

Contributions are welcome; see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence

[Apache License 2.0](LICENSE). The name and logo are covered by [TRADEMARKS.md](TRADEMARKS.md).
