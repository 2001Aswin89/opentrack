# Running OpenTrack on your own server

OpenTrack is one container and a Postgres database. These steps run both with Docker Compose on
any machine with Docker: a 1 GB virtual server, a home server or your own computer.

## 1. Start it

```bash
git clone https://github.com/2001Aswin89/opentrack.git
cd opentrack/docker
cp .env.example .env
```

Open `.env` and set `POSTGRES_PASSWORD` to a long random value (for example the output of
`openssl rand -hex 24`). Then:

```bash
docker compose up -d
```

The first start builds the image, creates the database and applies the migrations. Open
<http://localhost:3000/app> (or the server's address). `docker compose logs -f app` shows what it
is doing.

## 2. Your own domain with HTTPS

1. Point your domain's DNS (an `A` record) at the server.
2. In `.env`, set `DOMAIN=tracker.example.com` and `TRUST_PROXY=true`.
3. Start with the `https` profile, which adds Caddy. Caddy gets and renews the certificate itself:

```bash
docker compose --profile https up -d
```

Ports 80 and 443 must be open. With another proxy (nginx, Traefik), forward to port 3000, pass
the `Host` header or set `X-Forwarded-Host`, and set `TRUST_PROXY=true`.

## 3. Backups

Back up before every upgrade. A database dump holds everything:

```bash
docker compose exec -T db pg_dump -U opentrack -Fc opentrack > opentrack-$(date +%F).dump
```

To restore it into a fresh installation:

```bash
docker compose up -d db
docker compose exec -T db pg_restore -U opentrack -d opentrack --clean --if-exists < opentrack-2026-11-03.dump
docker compose up -d
```

An **export** is the portable alternative: one JSON file that any OpenTrack server of the same or
a newer version can load. Download it in Settings (Your data), or:

```bash
docker compose exec app node --experimental-strip-types scripts/cli.mts workspace:export --file /tmp/export.json
docker compose cp app:/tmp/export.json ./export.json
```

To load it into a new, empty installation:

```bash
docker compose cp ./export.json app:/tmp/export.json
docker compose exec app node --experimental-strip-types scripts/cli.mts workspace:import --file /tmp/export.json
```

## 4. Upgrading

```bash
docker compose exec -T db pg_dump -U opentrack -Fc opentrack > before-upgrade.dump
git pull
docker compose up -d --build
```

New migrations are applied when the app starts. They only move forward; if an upgrade goes
wrong, restore the dump with the previous version.

## 5. Settings

Set these in `docker/.env` (Compose passes them on) or in the container's environment.

| Setting | Default | What it does |
|---|---|---|
| `DATABASE_URL` | set by Compose | The Postgres address the app uses. |
| `DATABASE_URL_MIGRATE` | `DATABASE_URL` | A direct (not pooled) address for migrations; required with `DB_POOLED=true`. |
| `DB_POOL_MAX` | 10 | Connections per app container. Keep replicas × this below Postgres `max_connections` minus 10. |
| `DB_POOLED` | false | True when `DATABASE_URL` points at PgBouncer in transaction mode. |
| `MIGRATE_ON_BOOT` | true | False when migrations run as a separate step (`scripts/db-migrate.mts`). |
| `TRUST_PROXY` | false | True behind a reverse proxy that sets `X-Forwarded-Host`. |
| `RATE_LIMIT_READ_PER_MIN` | 600 | Reads per person per minute; 0 turns the limit off. |
| `RATE_LIMIT_WRITE_PER_MIN` | 120 | Changes per person per minute; 0 turns the limit off. |
| `RATE_LIMIT_EXPORT_PER_MIN` | 1 | Exports per workspace per minute. |
| `MAINTENANCE_ENABLED` | true | Housekeeping inside the app; false when cron runs `maintenance:run` instead. |
| `MAINTENANCE_INTERVAL_MIN` | 15 | Minutes between housekeeping runs. |
| `SOFT_DELETE_RETENTION_DAYS` | 30 | Deleted tasks are removed for good after this many days. |
| `ACTIVITY_RETENTION_DAYS` | 0 | Task history older than this is removed; 0 keeps it all. |
| `PORT` | 3000 | The port inside the container. |

## 6. Running without Docker

With Node 22 and Postgres 15 or newer:

```bash
npm ci
OPENTRACK_STANDALONE=1 npm run build
cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/
DATABASE_URL=postgres://user:password@localhost:5432/opentrack npm run db:migrate
DATABASE_URL=postgres://user:password@localhost:5432/opentrack node .next/standalone/server.js
```

## 7. The command line

`node --experimental-strip-types scripts/cli.mts --help` inside the container (or
`npm run cli -- --help` in a checkout) lists the admin commands: `maintenance:run`,
`workspace:export` and `workspace:import`.
