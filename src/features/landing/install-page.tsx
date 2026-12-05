import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

import { GuideMarkdown } from "./guide-markdown";
import type { InstallGuideFile } from "./install-guides";
import { SiteFrame } from "./landing-page";
import type { SiteLinks } from "./site-links";

/** An install guide as the page shows it: its anchor, its label and its Markdown. */
export type InstallGuide = InstallGuideFile & { source: string };

const SECTION = "mx-auto w-full max-w-(--width-site) px-4 sm:px-6 lg:px-8";

/**
 * The install page (S43-03, S43-06): both guides from docker/guides/, one after the other, with a
 * link to each at the top and to the full self-hosting guide at the end. No client code.
 */
export function InstallPage({ links, guides }: { links: SiteLinks; guides: InstallGuide[] }) {
  return (
    <SiteFrame links={links}>
      <section aria-labelledby="install-heading" className={cn(SECTION, "pt-10 sm:pt-16")}>
        <div className="flex max-w-(--width-reading) flex-col items-start gap-5">
          <h1
            id="install-heading"
            className="text-display font-semibold tracking-tight text-balance text-fg"
          >
            {t("install.heading")}
          </h1>
          <p className="text-lg text-pretty text-fg-secondary">{t("install.body")}</p>
          <nav aria-label={t("install.choose")} className="mt-2 flex flex-wrap gap-3">
            {guides.map((guide) => (
              <a
                key={guide.id}
                href={`#${guide.id}`}
                className={cn(buttonVariants({ variant: "secondary" }), "h-11 px-5 text-md")}
              >
                {t(guide.label)}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {guides.map((guide) => (
        <section
          key={guide.id}
          id={guide.id}
          aria-label={t(guide.label)}
          className={cn(SECTION, "scroll-mt-6 pt-16 lg:pt-20")}
        >
          <div className="max-w-(--width-reading) border-t border-border pt-10">
            <GuideMarkdown
              source={guide.source}
              guidePath={guide.path}
              repositoryFile={links.repositoryFile}
            />
          </div>
        </section>
      ))}

      <section aria-labelledby="install-more" className={cn(SECTION, "py-20 lg:py-28")}>
        <div className="flex max-w-(--width-reading) flex-col items-start gap-4 border-t border-border pt-10">
          <h2 id="install-more" className="text-3xl font-semibold tracking-tight text-fg">
            {t("install.moreHeading")}
          </h2>
          <p className="text-md text-fg-secondary">{t("install.moreBody")}</p>
          <a
            href={links.selfHostDocs}
            className={cn(buttonVariants({ variant: "secondary" }), "mt-2 h-11 px-5 text-md")}
          >
            {t("landing.selfHostDocs")}
            <ArrowRightIcon aria-hidden className="size-4" />
          </a>
        </div>
      </section>
    </SiteFrame>
  );
}
