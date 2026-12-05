import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";

import { InlineScript } from "@/components/inline-script";
import { t } from "@/lib/i18n";
import { themeBootstrapScript } from "@/lib/theme/theme";
import { ThemeProvider } from "@/lib/theme/theme-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: t("app.name"), template: `%s - ${t("app.name")}` },
  description: t("app.description"),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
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
