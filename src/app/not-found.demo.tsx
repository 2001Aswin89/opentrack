import type { Metadata } from "next";

import { SiteNotFound } from "@/features/landing/landing-page";
import { siteLinks } from "@/features/landing/site-links";
import { t } from "@/lib/i18n";
import { loadSiteSettings } from "@/server/config/site";

export const metadata: Metadata = { title: t("notFound.heading") };

/** The site's 404 page (404.html), which static hosts serve for any missing address (S8-05). */
export default function NotFound() {
  return <SiteNotFound links={siteLinks(loadSiteSettings())} />;
}
