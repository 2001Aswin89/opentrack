"use client";

import { NavLink } from "@/lib/nav/context";
import { t } from "@/lib/i18n";
import { useDocumentTitle } from "@/lib/use-document-title";

export function NotFoundScreen() {
  useDocumentTitle([t("notFound.heading")]);
  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col items-start gap-2 px-4 py-12 sm:px-6">
      <h1 className="text-xl font-semibold text-fg">{t("notFound.heading")}</h1>
      <p className="text-sm text-fg-secondary">{t("notFound.body")}</p>
      <NavLink
        to={{ name: "home" }}
        className="text-sm text-accent underline-offset-4 hover:underline"
      >
        {t("notFound.home")}
      </NavLink>
    </div>
  );
}
