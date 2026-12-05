# Making a release

A release is a tag such as `v0.1.0` on `main`. Pushing the tag runs
`.github/workflows/release.yml`, which publishes the container image to GitHub Container Registry
(amd64 and arm64) and a GitHub release whose notes are the version's section of
[CHANGELOG.md](../CHANGELOG.md). Only maintainers tag releases ([GOVERNANCE.md](../GOVERNANCE.md)).

## 1. Get `main` ready

Every pull request for the release is merged, and CI passes on `main`. Then, on an up-to-date
checkout of `main`, run every gate:

```bash
npm ci
```

```bash
npm run check
```

```bash
npm run build
```

```bash
npm run build:demo
```

```bash
npx playwright test
```

With Postgres running and `TEST_DATABASE_URL` set
([ADR 0017](adr/0017-contributor-database-workflow-testdatabaseurl-docker-optional.md)):

```bash
npm run test:int
```

```bash
npm run test:server
```

With Docker running, the shipped Compose file from start to upgrade:

```bash
npm run release:check
```

From the second release on, also check the upgrade from the release before, with
`RELEASE_CHECK_FROM_IMAGE=ghcr.io/<owner>/plotstead:<previous version>` set
([docker/README.md](../docker/README.md#8-checking-a-release)).

## 2. Set the version and the date

In one pull request:

1. Set `version` in `package.json` (and run `npm install` so `package-lock.json` agrees). Until
   1.0, a release with new features or any change to `/api/v1` or the export format raises the
   minor number (0.1.0 to 0.2.0); one with only fixes raises the last (0.1.0 to 0.1.1).
2. In `CHANGELOG.md`, move what is under **Unreleased** into a section for the version, headed
   with today's date: `## [0.2.0] - 2026-12-01`. Add its link at the end of the file.
3. Check the notes as they will be published:

```bash
node scripts/release-notes.mjs v0.2.0
```

It refuses a version that is not the one in `package.json` and a section without a date, and the
release workflow runs it first, so a mistake stops the release before anything is published.

## 3. Tag it

After that pull request is merged, on `main`:

```bash
git pull
```

```bash
git tag -a v0.2.0 -m "Plotstead 0.2.0"
```

```bash
git push origin v0.2.0
```

## 4. Check what was published

1. **Actions**: the Release workflow passed.
2. **Releases**: the new release shows the changelog section.
3. **Packages**: `plotstead` has the version, `0.2` and `latest` tags. The first time, open the
   package's settings and make it public, or nobody else can pull it.
4. On a spare machine or a throwaway folder, follow [docker/guides/own-computer.md](../docker/guides/own-computer.md)
   with `PLOTSTEAD_IMAGE=ghcr.io/<owner>/plotstead:0.2.0` in `.env`, and sign in.

If something is wrong, do not move the tag: fix it on `main` and release the next patch version.
