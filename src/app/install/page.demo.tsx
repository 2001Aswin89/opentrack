import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Metadata } from "next";

import { INSTALL_GUIDES } from "@/features/landing/install-guides";
import { InstallPage } from "@/features/landing/install-page";
import { siteLinks } from "@/features/landing/site-links";
import { t } from "@/lib/i18n";
import { loadSiteSettings } from "@/server/config/site";

export const metadata: Metadata = {
  title: t("install.title"),
  description: t("install.description"),
};

/** The install page of the static site (S43-03): the self-hosting guides as web pages. */
export default function InstallRoute() {
  const guides = INSTALL_GUIDES.map((guide) => ({
    ...guide,
    source: readFileSync(join(process.cwd(), guide.path), "utf8"),
  }));
  return <InstallPage links={siteLinks(loadSiteSettings())} guides={guides} />;
}
