import type { Metadata } from "next";
import { Suspense } from "react";

import { JoinScreen } from "@/features/members/join-screen";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("app.name") };

/**
 * Joining a workspace with an invite link (docs/LLD-frontend.md 2; TEST-PLAN S61-08). The link's
 * token is known only when the page is asked for, so the screen streams in within Suspense.
 */
export default function InvitePage() {
  return (
    <Suspense fallback={null}>
      <JoinScreen />
    </Suspense>
  );
}
