import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";

import { InlineScript } from "@/components/inline-script";
import { t } from "@/lib/i18n";
import { themeBootstrapScript } from "@/lib/theme/theme";
import { ThemeProvider } from "@/lib/theme/theme-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: t("app.demoTitle"),
  description: t("app.description"),
};

/** Root layout of the static demo build (docs/LLD-frontend.md 2.1). */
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
