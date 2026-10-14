# OpenTrack

Free, self-hosted project tracking for freelancers and small businesses.

> **Status: early development (M0).** Nothing is ready to use yet. The plan and the design are public in [`PLAN.md`](PLAN.md) and [`docs/`](docs/).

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

## Changing the look

Every colour and design value lives in one file, [`src/theme/tokens.css`](src/theme/tokens.css). Change a value there and it applies everywhere. Self-hosters will also be able to override values without rebuilding (see [`docs/DESIGN.md`](docs/DESIGN.md) section 0).

## Development

Requires Node.js 22.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. Other scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run check` to run all checks.

Contributions are welcome; see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence

[Apache License 2.0](LICENSE). "OpenTrack" is a working name and may change before the first release.
