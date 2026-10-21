import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";

import { InlineScript } from "@/components/inline-script";
import { t } from "@/lib/i18n";
import { themeBootstrapScript } from "@/lib/theme/theme";
import { ThemeProvider } from "@/lib/theme/theme-provider";
import { loadSiteSettings } from "@/server/config/site";

import "./globals.css";

const site = loadSiteSettings();

/** The share image (public/og-image.png, from `npm run brand`) and its size. */
const SHARE_IMAGE = { path: "/og-image.png", width: 1200, height: 630 };

/**
 * Titles and share previews (S8-09). Link previews need an absolute image address, so the image is
 * listed only when the site's public address (OPENTRACK_SITE_URL) is known.
 */
export const metadata: Metadata = {
  title: { default: t("landing.title"), template: "%s" },
  description: t("landing.description"),
  openGraph: {
    type: "website",
    siteName: t("app.name"),
    title: t("landing.title"),
    description: t("landing.description"),
    ...(site.siteUrl
      ? {
          url: `${site.siteUrl}/`,
          images: [
            {
              url: `${site.siteUrl}${SHARE_IMAGE.path}`,
              width: SHARE_IMAGE.width,
              height: SHARE_IMAGE.height,
              alt: t("landing.shareAlt"),
            },
          ],
        }
      : {}),
  },
  twitter: { card: site.siteUrl ? "summary_large_image" : "summary" },
};

/** Root layout of the static demo site: the landing page and the demo (LLD-frontend 2.1). */
export default function DemoRootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={themeBootstrapScript()} />
      </head>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
