import type { Metadata } from "next";

import { ServerApp } from "@/features/shell/server-app";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("app.name") };

/** The app, running on the server's data (docs/LLD-frontend.md 2). */
export default function AppPage() {
  return <ServerApp />;
}
