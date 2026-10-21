# OpenTrack

Free, self-hosted project tracking for freelancers and small businesses.

> **Status: preview.** The whole interface works as a demo in your browser, with sample projects; nothing you type leaves your computer. The self-hosted release is being built next. The plan and the design are public in [`PLAN.md`](PLAN.md) and [`docs/`](docs/).

## Why OpenTrack

- **Free and open source** under the Apache 2.0 licence. Anyone may run it, change it and offer it to others.
- **Your data stays with you.** It runs on your own server, or on your own computer; nothing is sent anywhere else.
- **Small and simple.** One container and a Postgres database, sized to run on the cheapest servers.
- **Built for real work.** Projects, tasks, list and board views, labels, and (in v0.1) invite links, roles and comments for small teams.

## Documentation

| Document | What it covers |
|---|---|
| [`PLAN.md`](PLAN.md) | Scope, milestones and decisions |
| [`docs/HLD.md`](docs/HLD.md) | Architecture decisions |
| [`docs/LLD-backend.md`](docs/LLD-backend.md) | Data model, API, services, operations |
| [`docs/LLD-frontend.md`](docs/LLD-frontend.md) | Screens, state, drag and drop |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Design system: colours, type, components, writing style |
| [`docs/TEST-PLAN.md`](docs/TEST-PLAN.md) | Test scenarios for every step |
| [`docs/PUBLISHING.md`](docs/PUBLISHING.md) | Publishing the demo site, screenshots and brand files |

## Changing the look

Every colour and design value lives in one file, [`src/theme/tokens.css`](src/theme/tokens.css). Change a value there and it applies everywhere. Self-hosters will also be able to override values without rebuilding (see [`docs/DESIGN.md`](docs/DESIGN.md) section 0).

## Development

Requires Node.js 22.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. Other scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run check` to run all checks.

The demo site (a landing page and the demo, all static) builds with `npm run build:demo` into `dist-demo`; serve it with `npm run serve:demo` and open http://localhost:4173. End-to-end tests: `npx playwright test`. Publishing it: [`docs/PUBLISHING.md`](docs/PUBLISHING.md).

Contributions are welcome; see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence

[Apache License 2.0](LICENSE). "OpenTrack" is a working name and may change before the first release.
