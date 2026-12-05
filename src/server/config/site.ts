import * as z from "zod/mini";

/**
 * Build settings of the static demo site (HLD 4.4, LLD-frontend 2.1, DESIGN.md 12). They are read
 * once when the site is built and baked into its pages; an invalid value stops the build.
 *
 * - `OPENTRACK_BASE_PATH`: where the site lives on its host, such as `/opentrack` for a GitHub
 *   Pages project site. Empty (the default) for the root of a domain.
 * - `OPENTRACK_SITE_URL`: the site's public address, for absolute links in share previews.
 *   Optional; without it, previews show text but no image.
 * - `OPENTRACK_DEMO_DIST`: the folder the demo build is written to (default `dist-demo`).
 * - `OPENTRACK_REPOSITORY_URL`: the source code link on the landing page.
 */

const DEFAULT_DIST = "dist-demo";
const DEFAULT_REPOSITORY_URL = "https://github.com/2001Aswin89/opentrack";

const trailingSlashes = (value: string) => value.replace(/\/+$/, "");

const BasePath = z.pipe(
  z.pipe(z.string().check(z.trim()), z.transform(trailingSlashes)),
  z
    .string()
    .check(
      z.regex(
        /^(\/[A-Za-z0-9._~-]+)*$/,
        'OPENTRACK_BASE_PATH must be empty or a path such as "/opentrack" (letters, digits, ".", "_", "~" and "-").',
      ),
    ),
);

const HttpUrl = (name: string) =>
  z.pipe(
    z.url({ protocol: /^https?$/, error: `${name} must be a full http or https address.` }),
    z.transform(trailingSlashes),
  );

const DistDir = z
  .string()
  .check(
    z.trim(),
    z.regex(
      /^[A-Za-z0-9._-]+$/,
      "OPENTRACK_DEMO_DIST must be a folder name inside the project, such as dist-demo.",
    ),
  );

const SiteEnv = z.object({
  OPENTRACK_BASE_PATH: z._default(BasePath, ""),
  OPENTRACK_SITE_URL: z.optional(HttpUrl("OPENTRACK_SITE_URL")),
  OPENTRACK_DEMO_DIST: z._default(DistDir, DEFAULT_DIST),
  OPENTRACK_REPOSITORY_URL: z._default(HttpUrl("OPENTRACK_REPOSITORY_URL"), DEFAULT_REPOSITORY_URL),
});

export type SiteSettings = {
  /** "" or "/opentrack"; never ends with a slash. */
  basePath: string;
  /** The public address without a trailing slash, if known. */
  siteUrl: string | undefined;
  distDir: string;
  repositoryUrl: string;
};

type Env = Record<string, string | undefined>;

/** Reads and checks the settings; throws one message listing every invalid value. */
export function loadSiteSettings(env: Env = process.env): SiteSettings {
  // An empty variable means "not set", as shells and CI files often export empty values.
  const given = Object.fromEntries(
    Object.keys(SiteEnv.shape).flatMap((key) => (env[key] ? [[key, env[key]]] : [])),
  );
  const result = SiteEnv.safeParse(given);
  if (!result.success) {
    throw new Error(
      `Invalid site settings:\n${result.error.issues.map((issue) => `  - ${issue.message}`).join("\n")}`,
    );
  }
  const settings = result.data;
  return {
    basePath: settings.OPENTRACK_BASE_PATH,
    siteUrl: settings.OPENTRACK_SITE_URL,
    distDir: settings.OPENTRACK_DEMO_DIST,
    repositoryUrl: settings.OPENTRACK_REPOSITORY_URL,
  };
}

/** A site path ("/demo/", "/screenshots/board.png") under the base path. */
export function sitePath(settings: Pick<SiteSettings, "basePath">, path: string): string {
  return `${settings.basePath}${path.startsWith("/") ? path : `/${path}`}`;
}
