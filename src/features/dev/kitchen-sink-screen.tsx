"use client";

import { Button } from "@/components/ui/button";
import { CategoryChip } from "@/components/ui/category-chip";
import { TextField } from "@/components/ui/text-field";
import { t, type MessageKey } from "@/lib/i18n";
import { PALETTE } from "@/shared/palette";

/** Every component in every state, for visual review (docs/LLD-frontend.md section 8). */
export function KitchenSinkScreen() {
  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-fg">{t("kitchenSink.title")}</h1>
        <p className="text-sm text-fg-secondary">{t("kitchenSink.body")}</p>
      </header>

      <section aria-labelledby="ks-buttons" className="flex flex-col gap-3">
        <h2 id="ks-buttons" className="text-lg font-semibold text-fg">
          {t("kitchenSink.buttons")}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button>{t("kitchenSink.primary")}</Button>
          <Button variant="secondary">{t("kitchenSink.secondary")}</Button>
          <Button variant="ghost">{t("kitchenSink.ghost")}</Button>
          <Button variant="danger">{t("kitchenSink.danger")}</Button>
          <Button variant="accent">{t("kitchenSink.accent")}</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button pending>{t("kitchenSink.pending")}</Button>
          <Button disabled>{t("kitchenSink.disabled")}</Button>
          <Button size="compact" variant="secondary">
            {t("kitchenSink.secondary")}
          </Button>
        </div>
      </section>

      <section aria-labelledby="ks-fields" className="flex flex-col gap-3">
        <h2 id="ks-fields" className="text-lg font-semibold text-fg">
          {t("kitchenSink.fields")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t("kitchenSink.fieldLabel")}
            placeholder={t("kitchenSink.fieldPlaceholder")}
            helper={t("kitchenSink.fieldHelper")}
            autoComplete="off"
          />
          <TextField
            label={t("kitchenSink.fieldLabel")}
            error={t("kitchenSink.fieldError")}
            autoComplete="off"
          />
        </div>
      </section>

      <section aria-labelledby="ks-palette" className="flex flex-col gap-3">
        <h2 id="ks-palette" className="text-lg font-semibold text-fg">
          {t("home.paletteHeading")}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {PALETTE.map((color) => (
            <li key={color}>
              <CategoryChip color={color}>{t(`palette.${color}` as MessageKey)}</CategoryChip>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
