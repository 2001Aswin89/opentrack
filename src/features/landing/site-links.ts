import { sitePath, type SiteSettings } from "@/server/config/site";

import type { LandingLinks } from "./landing-sections";

/**
 * The static site's links, under its base path (S8-05). Absolute paths, because the 404 page is
 * served for missing addresses at any depth, where relative links would point elsewhere.
 */
export function siteLinks(site: SiteSettings): LandingLinks & { home: string } {
  const at = (path: string) => sitePath(site, path);
  const capture = (name: string) => ({
    light: at(`/screenshots/${name}-light.webp`),
    dark: at(`/screenshots/${name}-dark.webp`),
  });
  return {
    home: at("/"),
    demo: at("/demo/"),
    source: site.repositoryUrl,
    licence: `${site.repositoryUrl}/blob/main/LICENSE`,
    screenshots: { board: capture("board"), phone: capture("phone-list") },
  };
}
