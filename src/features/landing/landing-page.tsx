import type { ReactNode } from "react";

import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

import {
  Audience,
  Closing,
  DemoButton,
  Features,
  Hero,
  Questions,
  SourceLink,
  Steps,
} from "./landing-sections";
import type { SiteLinks } from "./site-links";

const FRAME = "mx-auto flex w-full max-w-(--width-site) items-center px-4 sm:px-6 lg:px-8";

/** Header and footer shared by the site's pages: the landing page, the install page and the 404. */
export function SiteFrame({ links, children }: { links: SiteLinks; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header>
        <div className={cn(FRAME, "h-16 justify-between gap-4")}>
          <a href={links.home} aria-label={t("landing.home")} className="rounded-control text-lg">
            <Logo />
          </a>
          <div className="flex items-center gap-5">
            <a
              href={links.install}
              className="rounded-control text-sm font-medium text-fg-secondary hover:text-fg"
            >
              {t("landing.selfHost")}
            </a>
            {/* On phones the source link is in the footer. */}
            <SourceLink href={links.source} className="hidden sm:inline-flex" />
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer>
        <div className={cn(FRAME, "flex-wrap justify-between gap-x-8 gap-y-4 py-8")}>
          <Logo className="text-md" />
          <nav aria-label={t("landing.footerNav")}>
            <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-fg-secondary">
              <li>
                <a href={links.demo} className="hover:text-fg">
                  {t("landing.tryDemo")}
                </a>
              </li>
              <li>
                <a href={links.install} className="hover:text-fg">
                  {t("landing.selfHost")}
                </a>
              </li>
              <li>
                <a href={links.selfHostDocs} className="hover:text-fg">
                  {t("landing.selfHostDocs")}
                </a>
              </li>
              <li>
                <a href={links.source} className="hover:text-fg">
                  {t("landing.source")}
                </a>
              </li>
              <li>
                <a href={links.licence} className="hover:text-fg">
                  {t("landing.licence")}
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/**
 * The site's home page next to the demo (DESIGN.md 12): what Plotstead is, who it is for, how to
 * run it, what works today, common questions, and the way into the demo. Rendered at build time; no client code.
 */
export function LandingPage({ links }: { links: SiteLinks }) {
  return (
    <SiteFrame links={links}>
      <Hero links={links} />
      <Audience links={links} />
      <Steps links={links} />
      <Features links={links} />
      <Questions />
      <Closing links={links} />
    </SiteFrame>
  );
}

/** What static hosts show for a missing address. */
export function SiteNotFound({ links }: { links: SiteLinks }) {
  return (
    <SiteFrame links={links}>
      <section className={cn(FRAME, "flex-col items-start gap-5 py-20")}>
        <h1 className="text-3xl font-semibold tracking-tight text-fg">{t("notFound.heading")}</h1>
        <p className="text-md text-fg-secondary">{t("notFound.body")}</p>
        <div className="flex flex-wrap gap-3">
          <DemoButton href={links.demo} />
          <a
            href={links.home}
            className={cn(buttonVariants({ variant: "secondary" }), "h-11 px-5 text-md")}
          >
            {t("landing.goHome")}
          </a>
        </div>
      </section>
    </SiteFrame>
  );
}
