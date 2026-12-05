# syntax=docker/dockerfile:1
# The Plotstead server image (LLD-backend 10.1): Next.js standalone output, run as a non-root
# user, migrations applied at start (MIGRATE_ON_BOOT=false turns that off). docker/README.md
# says how to run it; docker/docker-compose.yml runs it with Postgres.

ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

FROM deps AS build
COPY . .
ENV PLOTSTEAD_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Only what runs: the start script, the command line and the migrations need these too.
FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM ${NODE_IMAGE} AS runtime
ARG VERSION=dev
LABEL org.opencontainers.image.title="Plotstead" \
      org.opencontainers.image.description="Self-hosted project and task tracking" \
      org.opencontainers.image.source="https://github.com/2001Aswin89/plotstead" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.version="${VERSION}"
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S -g 10001 app && adduser -S -D -H -u 10001 -G app app
# The server and its command line run with node alone; the package managers that come with the
# base image are not needed and carry vulnerabilities of their own (docs/TEST-PLAN.md S38-03).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn* \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg

COPY --from=build /app/.next/standalone ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY package.json ./
COPY migrations ./migrations
COPY scripts/start.mts scripts/cli.mts scripts/db-migrate.mts ./scripts/
COPY src/server ./src/server
COPY src/shared ./src/shared

USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/v1/healthz >/dev/null || exit 1
CMD ["node", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "scripts/start.mts"]
