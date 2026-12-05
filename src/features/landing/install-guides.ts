import type { MessageKey } from "@/lib/i18n";

/**
 * The install guides the site shows (S43-03), in page order: Markdown files in the repository,
 * read at build time, so the site and docker/guides/ never disagree. A test checks every guide in
 * that folder is listed here.
 */
export type InstallGuideFile = { id: string; label: MessageKey; path: string };

export const INSTALL_GUIDES: InstallGuideFile[] = [
  { id: "server", label: "install.onServer", path: "docker/guides/vps.md" },
  { id: "computer", label: "install.onComputer", path: "docker/guides/own-computer.md" },
  { id: "render", label: "install.onRender", path: "docker/guides/render.md" },
];
