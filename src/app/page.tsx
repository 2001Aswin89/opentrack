import { CategoryChip } from "@/components/ui/category-chip";
import { t, type MessageKey } from "@/lib/i18n";
import { PALETTE } from "@/shared/palette";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-(--width-page) flex-col justify-center gap-6 px-4 py-12 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-fg" translate="no">
          {t("app.name")}
        </h1>
        <p className="text-md text-fg-secondary">{t("app.description")}</p>
        <p className="text-sm text-fg-muted">{t("home.status")}</p>
      </header>

      <section
        aria-labelledby="palette-heading"
        className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-1"
      >
        <h2 id="palette-heading" className="text-sm font-medium text-fg">
          {t("home.paletteHeading")}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {PALETTE.map((color) => (
            <li key={color}>
              <CategoryChip color={color}>{t(`palette.${color}` as MessageKey)}</CategoryChip>
            </li>
          ))}
        </ul>
        <p className="text-xs text-fg-muted">{t("home.paletteNote")}</p>
      </section>
    </main>
  );
}
