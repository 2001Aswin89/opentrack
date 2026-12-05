# Running Plotstead on your own server

Plotstead is one container and a Postgres database. These steps run both with Docker Compose on
any machine with Docker: a 1 GB virtual server, a home server or your own computer.

Step by step from nothing: [on a 1 GB virtual server](guides/vps.md),
[on your own computer](guides/own-computer.md) or [on Render](guides/render.md) (no command line).

> **Your first sign-in.** The first time you open Plotstead it asks for a setup token, then you
> make the owner account. The app prints the token in its log when it first starts
> (`docker compose logs app`), or uses `SETUP_TOKEN` if you set one in `.env`. Compose opens the
> app to this computer only (`APP_BIND`); to reach it from the internet, use your own domain with
> HTTPS (section 2), so passwords and sessions never cross the network in the clear.

## 1. Start it

```bash
git clone https://github.com/2001Aswin89/plotstead.git
cd plotstead/docker
cp .env.example .env
```

Open `.env` and set `POSTGRES_PASSWORD` to a long random value (for example the output of
`openssl rand -hex 24`). Then:

```bash
docker compose up -d --build
```

The first start builds the image from this checkout, creates the database and applies the
migrations (with a published image in `PLOTSTEAD_IMAGE`, leave out `--build`). Open
<http://localhost:3000/app>, enter the setup token from `docker compose logs app` and make your
account. `docker compose logs -f app` shows what it is doing. Lost the token? Make a new one with
`docker compose exec app node --experimental-strip-types scripts/cli.mts setup:token --rotate`.

## 2. Your own domain with HTTPS

To reach Plotstead from anywhere, on your own domain. Sign-in cookies are marked Secure on HTTPS.

1. Point your domain's DNS (an `A` record) at the server.
2. In `.env`, set `DOMAIN=tracker.example.com` and `TRUST_PROXY=true`.
3. Start with the `https` profile, which adds Caddy. Caddy gets and renews the certificate itself:

```bash
docker compose --profile https up -d
```

Ports 80 and 443 must be open.

### Other reverse proxies

Any proxy works if it forwards to port 3000 and passes the original host; set
`TRUST_PROXY=true` so the app believes it. With the proxy on the same machine, the app's port can
stay closed to the network.

nginx:

```nginx
server {
    listen 443 ssl;
    server_name tracker.example.com;
    # ssl_certificate and ssl_certificate_key as for any site

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Traefik (labels on the `app` service, in a `docker-compose.override.yml` next to the compose
file):

```yaml
services:
  app:
    labels:
      - traefik.enable=true
      - traefik.http.routers.plotstead.rule=Host(`tracker.example.com`)
      - traefik.http.routers.plotstead.tls.certresolver=letsencrypt
      - traefik.http.services.plotstead.loadbalancer.server.port=3000
```

Traefik passes the host by itself.

## 3. Backups

Back up before every upgrade. A database dump holds everything:

```bash
docker compose exec -T db pg_dump -U plotstead -Fc plotstead > plotstead-$(date +%F).dump
```

To restore it into a fresh installation (start only the database, restore, then start the rest):

```bash
docker compose up -d --wait db
docker compose exec -T db pg_restore -U plotstead -d plotstead --no-owner < plotstead-2026-11-03.dump
docker compose up -d
```

An **export** is the portable alternative: one JSON file that any Plotstead server of the same or
a newer version can load. Download it in Settings (Your data), or:

(The online demo has the same Download export in its Settings, so what you tried there can be
loaded into your own installation with `workspace:import` below.)

```bash
docker compose exec -T app node --experimental-strip-types scripts/cli.mts workspace:export --file /tmp/export.json
docker compose exec -T app cat /tmp/export.json > export.json
```

To load it into a new, empty installation:

```bash
docker compose exec -T app sh -c 'cat > /tmp/export.json' < export.json
docker compose exec -T app node --experimental-strip-types scripts/cli.mts workspace:import --file /tmp/export.json
```

(The container's files are read-only apart from `/tmp`, so the file goes in and out through the
command's input and output rather than `docker compose cp`.)

## 4. Upgrading

```bash
docker compose exec -T db pg_dump -U plotstead -Fc plotstead > before-upgrade.dump
git pull
docker compose up -d --build
```

With a published image (`PLOTSTEAD_IMAGE`) use `docker compose pull` and `docker compose up -d`
instead of `--build`. New migrations are applied when the app starts. They only move forward; if
an upgrade goes wrong, restore the dump with the previous version.

### Several app containers and rolling upgrades

The app keeps no state of its own, so you can run more than one container against one database
(behind a proxy that spreads requests across them). During a rolling upgrade old and new
containers run side by side: migrations add before they remove, so both versions keep working,
and a release whose migrations need downtime says so in its notes. Let one container (or
`scripts/db-migrate.mts` as a separate step, with `MIGRATE_ON_BOOT=false` on the others) apply
migrations; the migration lock keeps two from running at once. Housekeeping takes a lock too, so
only one container does each run.

### Connection budget

Each app container opens up to `DB_POOL_MAX` connections (10). Keep containers × `DB_POOL_MAX`,
plus a few for migrations and the command line, below Postgres's `max_connections` minus 10. The
compose file sets `max_connections=50`, enough for three containers. Beyond about eight, put
PgBouncer in transaction mode in front of Postgres, set `DB_POOLED=true`, and give
`DATABASE_URL_MIGRATE` a direct (not pooled) address for migrations.

## 5. Settings

Set these in `docker/.env`; Compose passes every one of them to the app.

| Setting | Default | What it does |
|---|---|---|
| `DATABASE_URL` | set by Compose | The Postgres address the app uses. |
| `DATABASE_URL_MIGRATE` | `DATABASE_URL` | A direct (not pooled) address for migrations; required with `DB_POOLED=true`. |
| `DB_POOL_MAX` | 10 | Connections per app container (see the connection budget). |
| `DB_POOLED` | false | True when `DATABASE_URL` points at PgBouncer in transaction mode. |
| `IDLE_TX_TIMEOUT_MS` | 30000 | Postgres ends a connection left idle inside a transaction after this many milliseconds. |
| `MIGRATE_ON_BOOT` | true | False when migrations run as a separate step (`scripts/db-migrate.mts`). |
| `TRUST_PROXY` | false | True behind a reverse proxy that sets `X-Forwarded-Host`, `-Proto` and `-For` (Caddy with the `https` profile does). |
| `INVITE_TTL_HOURS` | 168 | How long an invite link works, 1 to 720 hours. |
| `SETUP_TOKEN` | made at first start | The token first-run setup asks for, at least 16 characters; without it the app makes one and prints it once in its log. |
| `RATE_LIMIT_READ_PER_MIN` | 600 | Reads per person per minute; 0 turns the limit off. |
| `RATE_LIMIT_WRITE_PER_MIN` | 120 | Changes per person per minute; 0 turns the limit off. |
| `RATE_LIMIT_EXPORT_PER_MIN` | 1 | Exports per workspace per minute. |
| `RATE_LIMIT_SIGN_IN_PER_10MIN` | 10 | Tries at signing in or setting up per email (and per address behind a trusted proxy) in 10 minutes; each address gets five times as many across all emails. 0 turns it off. |
| `MAINTENANCE_ENABLED` | true | Housekeeping inside the app; false when cron runs `maintenance:run` instead. |
| `MAINTENANCE_INTERVAL_MIN` | 15 | Minutes between housekeeping runs. |
| `SOFT_DELETE_RETENTION_DAYS` | 30 | Deleted tasks are removed for good after this many days. |
| `ACTIVITY_RETENTION_DAYS` | 0 | Task history older than this is removed; 0 keeps it all. |
| `PORT` | 3000 | The port inside the container. |

These ones are read by Compose itself:

| Compose setting | Default | What it does |
|---|---|---|
| `POSTGRES_PASSWORD` | none (required) | The database password. |
| `APP_PORT` | 3000 | The port the app is published on. |
| `APP_BIND` | 127.0.0.1 | Where that port is open: this computer only, or `0.0.0.0` for every network. |
| `PLOTSTEAD_IMAGE` | `ghcr.io/2001aswin89/plotstead:latest` | The image to run; `docker compose up --build` builds it from this checkout instead. |
| `DOMAIN` | localhost | The domain Caddy serves with the `https` profile. |

## 6. Running without Docker

With Node 22 and Postgres 15 or newer:

```bash
npm ci
PLOTSTEAD_STANDALONE=1 npm run build
cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/
DATABASE_URL=postgres://user:password@localhost:5432/plotstead npm run db:migrate
DATABASE_URL=postgres://user:password@localhost:5432/plotstead node .next/standalone/server.js
```

## 7. The command line

`node --experimental-strip-types scripts/cli.mts --help` inside the container (or
`npm run cli -- --help` in a checkout) lists the admin commands: `maintenance:run`,
`workspace:export`, `workspace:import` and `setup:token --rotate` (a new first-run setup token).

## 8. Checking a release

`npm run release:check` runs this compose file in throwaway projects the way these steps do:
start, settings, restart and upgrade, a backup and an export restored into fresh installations.
`RELEASE_CHECK_FROM_IMAGE=ghcr.io/2001aswin89/plotstead:<version>` starts from a published release,
so the upgrade is real.
