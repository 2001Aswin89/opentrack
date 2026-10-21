# Publishing the demo site

The demo site is static: a landing page at its root and the demo under `demo/`. It runs entirely in the visitor's browser, collects nothing, and can be served by any static host. This guide covers GitHub Pages (HLD, Demo hosting) and keeping the screenshots and brand files up to date.

## Before the first publish

These are the owner's decisions; the build does not depend on them.

1. **Name.** "OpenTrack" is a working name that collides with other projects (PLAN.md section 7). The name appears in one place, `app.name` in `src/messages/en.json`; the logo mark does not depend on it. After changing it, run the asset steps below.
2. **Repository visibility.** The landing page links to the source code. While the repository is private those links show GitHub's 404 page, and GitHub Pages for a private repository needs a paid GitHub plan. Make the repository public, or set `OPENTRACK_REPOSITORY_URL` to a public address.
3. **A look on a real phone** in light and dark (TEST-PLAN S7-10).

## Publish with GitHub Pages

1. In the repository on GitHub: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
2. **Actions > Publish the demo site > Run workflow.** With the defaults, the site is published at `https://<owner>.github.io/<repository>/`.
3. For a custom domain, set it up under Settings > Pages first, then run the workflow with `site_url` set to the domain (for example `https://opentrack.example.org`) and `base_path` empty.

The workflow only runs when started by hand, so nothing is published by accident. Each run replaces the published site.

## Build settings

Read once at build time and validated in `src/server/config/site.ts`; an invalid value stops the build with a message.

| Variable | Default | Meaning |
|---|---|---|
| `OPENTRACK_BASE_PATH` | empty | Where the site lives on its host, such as `/opentrack` for a project site. |
| `OPENTRACK_SITE_URL` | none | Public address, for the image in link previews. Without it, previews show the title and description only. |
| `OPENTRACK_REPOSITORY_URL` | this repository | The "Source code" and licence links. |
| `OPENTRACK_DEMO_DIST` | `dist-demo` | Output folder. |

To try a build locally, as a project site would be served:

```bash
npx cross-env OPENTRACK_BASE_PATH=/opentrack npm run build:demo
```

```bash
node scripts/serve-static.mjs dist-demo 4173 /opentrack
```

Then open http://localhost:4173/opentrack/. The end-to-end tests always build this way (into `dist-e2e`), so every test also checks the base path.

## Screenshots and brand files

The landing page shows real captures of the demo (DESIGN.md section 12), and the icons and share image are made from the design tokens (section 13). Refresh them after a visible change to the demo, a token change or a change of name, in this order:

```bash
npm run build:demo
```

```bash
npm run screenshots
```

```bash
npm run brand
```

`npm run screenshots` writes `public/screenshots/`; `npm run brand` writes `src/app/icon.svg`, `src/app/icon1.png`, `src/app/apple-icon.png`, `public/og-image.png` and `src/theme/brand-manifest.json`. A unit test (TEST-PLAN S8-11) fails when the brand files are older than their inputs. Commit the results, then rebuild before publishing.
