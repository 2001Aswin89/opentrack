import {
  ArrowRightIcon,
  CaretDownIcon,
  DeviceMobileIcon,
  DownloadSimpleIcon,
  GithubLogoIcon,
  HardDrivesIcon,
  KanbanIcon,
  LightningIcon,
  ListChecksIcon,
  MagnifyingGlassIcon,
  PaintBrushIcon,
  ReceiptIcon,
  SquaresFourIcon,
  StorefrontIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { t, type MessageKey } from "@/lib/i18n";

import { installSteps } from "./install-steps";
import { Screenshot } from "./screenshot";

/**
 * The landing page sections (DESIGN.md 12). Server components with no client code, so the page
 * reads in full without JavaScript (S8-07). Only shipped features are described.
 */

/** Links the sections need, already under the site's base path. */
type Capture = { light: string; dark: string };
export type LandingLinks = {
  demo: string;
  install: string;
  source: string;
  /** The repository's address for `git clone`. */
  clone: string;
  licence: string;
  screenshots: { board: Capture; phone: Capture; task: Capture };
};

const SECTION = "mx-auto w-full max-w-(--width-site) px-4 sm:px-6 lg:px-8";
const HEADING = "text-3xl font-semibold tracking-tight text-balance text-fg";
const BIG_BUTTON = "h-11 px-5 text-md";

/** The screenshots' pixel sizes (scripts/capture-screenshots.mts: 1320 x 600 and 390 x 844, 2x). */
const BOARD_SIZE = { width: 2640, height: 1200 };
const PHONE_SIZE = { width: 780, height: 1688 };
const TASK_SIZE = { width: 2400, height: 1400 };

export function DemoButton({ href, className }: { href: string; className?: string }) {
  return (
    <a href={href} className={cn(buttonVariants({ variant: "primary" }), BIG_BUTTON, className)}>
      {t("landing.tryDemo")}
      <ArrowRightIcon aria-hidden className="size-4" />
    </a>
  );
}

/** The way to the install page (S43-01); one label wherever it appears. */
export function SelfHostButton({ href, className }: { href: string; className?: string }) {
  return (
    <a href={href} className={cn(buttonVariants({ variant: "secondary" }), BIG_BUTTON, className)}>
      <HardDrivesIcon aria-hidden className="size-4" />
      {t("landing.selfHost")}
    </a>
  );
}

export function SourceLink({ href, className }: { href: string; className?: string }) {
  return (
    <a href={href} className={cn(buttonVariants({ variant: "secondary" }), className)}>
      <GithubLogoIcon aria-hidden className="size-4" />
      {t("landing.source")}
    </a>
  );
}

export function Hero({ links }: { links: LandingLinks }) {
  return (
    <section aria-labelledby="hero-heading" className={cn(SECTION, "pt-10 sm:pt-16 lg:pt-20")}>
      <div className="flex max-w-3xl flex-col items-start gap-5">
        <h1
          id="hero-heading"
          className="text-display font-semibold tracking-tight text-balance text-fg"
        >
          {t("landing.heroHeading")}
        </h1>
        <p className="max-w-xl text-lg text-pretty text-fg-secondary">{t("landing.heroBody")}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <DemoButton href={links.demo} />
          <SelfHostButton href={links.install} />
        </div>
      </div>
      <Screenshot
        src={links.screenshots.board}
        alt={t("landing.boardAlt")}
        {...BOARD_SIZE}
        className="mt-12 lg:mt-16"
      />
    </section>
  );
}

const EXAMPLES: { icon: Icon; text: MessageKey }[] = [
  { icon: StorefrontIcon, text: "landing.forExampleWebsite" },
  { icon: PaintBrushIcon, text: "landing.forExampleLogo" },
  { icon: ReceiptIcon, text: "landing.forExampleTax" },
];

export function Audience({ links }: { links: LandingLinks }) {
  return (
    <section
      aria-labelledby="audience-heading"
      className={cn(SECTION, "grid items-center gap-12 py-20 md:grid-cols-12 lg:py-28")}
    >
      <div className="flex flex-col gap-5 md:col-span-7">
        <h2 id="audience-heading" className={HEADING}>
          {t("landing.forHeading")}
        </h2>
        <p className="max-w-xl text-md text-fg-secondary">{t("landing.forBody")}</p>
        <p className="mt-4 text-md font-medium text-fg">{t("landing.forExamplesIntro")}</p>
        <ul className="flex flex-col gap-4">
          {EXAMPLES.map(({ icon: ExampleIcon, text }) => (
            <li key={text} className="flex items-start gap-3 text-md text-fg-secondary">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-accent-subtle text-accent">
                <ExampleIcon aria-hidden className="size-5" />
              </span>
              <span className="pt-1.5">{t(text)}</span>
            </li>
          ))}
        </ul>
      </div>
      <Screenshot
        src={links.screenshots.phone}
        alt={t("landing.phoneAlt")}
        {...PHONE_SIZE}
        className="mx-auto w-full max-w-72 md:col-span-5"
      />
    </section>
  );
}

/**
 * The guides' commands, written out (S43-02). They scroll inside their box on narrow screens, and
 * the box takes focus so the keyboard can scroll it too.
 */
export function CommandBlock({ commands }: { commands: string[] }) {
  return (
    <pre
      tabIndex={0}
      translate="no"
      className="overflow-x-auto rounded-card border border-border bg-surface-muted px-4 py-3 font-mono text-sm text-fg"
    >
      <code>{commands.join("\n")}</code>
    </pre>
  );
}

export function Steps({ links }: { links: LandingLinks }) {
  return (
    <section
      aria-labelledby="steps-heading"
      className={cn(SECTION, "flex flex-col gap-10 border-t border-border py-20 lg:py-28")}
    >
      <div className="flex max-w-xl flex-col gap-4">
        <h2 id="steps-heading" className={HEADING}>
          {t("landing.stepsHeading")}
        </h2>
        <p className="text-md text-fg-secondary">{t("landing.stepsBody")}</p>
      </div>
      <ol className="flex flex-col gap-8 lg:gap-6">
        {installSteps(links.clone).map(({ title, body, commands }, index) => (
          <li key={title} className="grid gap-4 lg:grid-cols-12 lg:items-start lg:gap-10">
            <div className="flex gap-4 lg:col-span-5">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border-strong font-mono text-sm text-fg-secondary"
              >
                {index + 1}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold text-fg">{t(title)}</h3>
                <p className="text-md text-fg-secondary">{t(body)}</p>
              </div>
            </div>
            <div className="min-w-0 lg:col-span-7">
              <CommandBlock commands={commands} />
            </div>
          </li>
        ))}
      </ol>
      <a
        href={links.install}
        className="inline-flex items-center gap-2 self-start text-md font-medium text-accent underline-offset-4 hover:underline"
      >
        {t("landing.stepsGuide")}
        <ArrowRightIcon aria-hidden className="size-4" />
      </a>
    </section>
  );
}

const FEATURES: { icon: Icon; title: MessageKey; body: MessageKey }[] = [
  { icon: KanbanIcon, title: "landing.featureBoardTitle", body: "landing.featureBoardBody" },
  {
    icon: LightningIcon,
    title: "landing.featureQuickAddTitle",
    body: "landing.featureQuickAddBody",
  },
  { icon: ListChecksIcon, title: "landing.featureTaskTitle", body: "landing.featureTaskBody" },
  { icon: MagnifyingGlassIcon, title: "landing.featureFindTitle", body: "landing.featureFindBody" },
  {
    icon: SquaresFourIcon,
    title: "landing.featureTemplateTitle",
    body: "landing.featureTemplateBody",
  },
  { icon: UsersThreeIcon, title: "landing.featureTeamTitle", body: "landing.featureTeamBody" },
  {
    icon: DownloadSimpleIcon,
    title: "landing.featureExportTitle",
    body: "landing.featureExportBody",
  },
  {
    icon: DeviceMobileIcon,
    title: "landing.featureAccessTitle",
    body: "landing.featureAccessBody",
  },
];

export function Features({ links }: { links: LandingLinks }) {
  return (
    <section
      aria-labelledby="features-heading"
      className={cn(SECTION, "grid gap-10 border-t border-border py-20 lg:grid-cols-12 lg:py-28")}
    >
      <h2 id="features-heading" className={cn(HEADING, "lg:col-span-4")}>
        {t("landing.featuresHeading")}
      </h2>
      <ul className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:col-span-8">
        {FEATURES.map(({ icon: FeatureIcon, title, body }) => (
          <li key={title} className="flex flex-col gap-2">
            <FeatureIcon aria-hidden className="size-6 text-accent" />
            <h3 className="mt-1 text-lg font-semibold text-fg">{t(title)}</h3>
            <p className="text-md text-fg-secondary">{t(body)}</p>
          </li>
        ))}
      </ul>
      <Screenshot
        src={links.screenshots.task}
        alt={t("landing.taskAlt")}
        {...TASK_SIZE}
        className="lg:col-span-12 lg:mt-6"
      />
    </section>
  );
}

const QUESTIONS: [MessageKey, MessageKey][] = [
  ["landing.faqCostQuestion", "landing.faqCostAnswer"],
  ["landing.faqDataQuestion", "landing.faqDataAnswer"],
  ["landing.faqHostQuestion", "landing.faqHostAnswer"],
  ["landing.faqTeamQuestion", "landing.faqTeamAnswer"],
  ["landing.faqBackupQuestion", "landing.faqBackupAnswer"],
  ["landing.faqTrackingQuestion", "landing.faqTrackingAnswer"],
];

export function Questions() {
  return (
    <section aria-labelledby="faq-heading" className={cn(SECTION, "pb-20 lg:pb-28")}>
      <div className="flex max-w-3xl flex-col gap-6">
        <h2 id="faq-heading" className={HEADING}>
          {t("landing.faqHeading")}
        </h2>
        <div className="divide-y divide-border border-y border-border">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-md font-medium text-fg [&::-webkit-details-marker]:hidden">
                {t(question)}
                <CaretDownIcon
                  aria-hidden
                  className="size-4 shrink-0 text-fg-muted transition-transform duration-(--motion-fast) group-open:rotate-180"
                />
              </summary>
              <p className="pb-5 text-md text-fg-secondary">{t(answer)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Closing({ links }: { links: LandingLinks }) {
  return (
    <section aria-labelledby="closing-heading" className="border-y border-border bg-surface">
      <div className={cn(SECTION, "flex flex-col items-start gap-5 py-16 lg:py-20")}>
        <h2 id="closing-heading" className={HEADING}>
          {t("landing.closingHeading")}
        </h2>
        <p className="max-w-xl text-md text-fg-secondary">{t("landing.closingBody")}</p>
        <DemoButton href={links.demo} className="mt-2" />
      </div>
    </section>
  );
}
