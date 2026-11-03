import type { MessageKey } from "@/lib/i18n";

/**
 * "Run it in three steps" on the landing page (S43-02). The commands are the install guides' own
 * (docker/README.md, docker/guides/); a test fails if they stop matching. `clone` is the
 * repository's address, from the site settings.
 */
export type InstallStep = { title: MessageKey; body: MessageKey; commands: string[] };

export function installSteps(clone: string): InstallStep[] {
  return [
    {
      title: "landing.stepGetTitle",
      body: "landing.stepGetBody",
      commands: [`git clone ${clone}`, "cd opentrack/docker"],
    },
    {
      title: "landing.stepPasswordTitle",
      body: "landing.stepPasswordBody",
      commands: ["cp .env.example .env"],
    },
    {
      title: "landing.stepStartTitle",
      body: "landing.stepStartBody",
      commands: ["docker compose up -d --build"],
    },
  ];
}
