import type { Metadata } from "next";

import { DemoApp } from "@/demo/demo-app";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("app.demoTitle") };

/** The demo (`npm run build:demo`), served under demo/; see docs/LLD-frontend.md 2.1. */
export default function DemoPage() {
  return <DemoApp />;
}
