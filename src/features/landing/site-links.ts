import { sitePath, type SiteSettings } from "@/server/config/site";

import type { LandingLinks } from "./landing-sections";

export type SiteLinks = LandingLinks & {
  home: string;
  /** The self-hosting guide in the repository (docker/README.md). */
  selfHostDocs: string;
  /** A file of the repository on GitHub, for links out of the install guides. */
  repositoryFile: (path: string) => string;
};

/**
 * The static site's links, under its base path (S8-05). Absolute paths, because the 404 page is
 * served for missing addresses at any depth, where relative links would point elsewhere.
 */
export function siteLinks(site: SiteSettings): SiteLinks {
  const at = (path: string) => sitePath(site, path);
  const capture = (name: string) => ({
    light: at(`/screenshots/${name}-light.webp`),
    dark: at(`/screenshots/${name}-dark.webp`),
  });
  const repositoryFile = (path: string) => `${site.repositoryUrl}/blob/main/${path}`;
  return {
    home: at("/"),
    demo: at("/demo/"),
    install: at("/install/"),
    source: site.repositoryUrl,
    clone: `${site.repositoryUrl}.git`,
    licence: repositoryFile("LICENSE"),
    selfHostDocs: repositoryFile("docker/README.md"),
    repositoryFile,
    screenshots: {
      board: capture("board"),
      phone: capture("phone-list"),
      task: capture("task"),
    },
  };
}
