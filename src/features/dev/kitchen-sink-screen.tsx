"use client";

import { CheckSquareIcon, TrashIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { CategoryChip } from "@/components/ui/category-chip";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { TextField } from "@/components/ui/text-field";
import { ThemeSelect } from "@/components/ui/theme-select";
import { useToast } from "@/components/ui/toast";
import { t, type MessageKey } from "@/lib/i18n";
import { PALETTE } from "@/shared/palette";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-lg font-semibold text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Every component in every state, for visual review (docs/LLD-frontend.md section 8). */
export function KitchenSinkScreen() {
  const { toast } = useToast();

  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-fg">{t("kitchenSink.title")}</h1>
        <p className="text-sm text-fg-secondary">{t("kitchenSink.body")}</p>
      </header>

      <Section id="ks-theme" title={t("kitchenSink.theme")}>
        <ThemeSelect />
      </Section>

      <Section id="ks-buttons" title={t("kitchenSink.buttons")}>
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
      </Section>

      <Section id="ks-fields" title={t("kitchenSink.fields")}>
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
      </Section>

      <Section id="ks-overlays" title={t("kitchenSink.overlays")}>
        <div className="flex flex-wrap items-center gap-2">
          <ConfirmDialog
            trigger={
              <Button variant="secondary">
                <TrashIcon aria-hidden className="size-4" />
                {t("kitchenSink.openConfirm")}
              </Button>
            }
            title={t("kitchenSink.confirmTitle")}
            description={t("kitchenSink.confirmBody")}
            confirmLabel={t("kitchenSink.confirmAction")}
            onConfirm={() => toast({ title: t("kitchenSink.confirmDone") })}
          />

          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">{t("kitchenSink.openDialog")}</Button>
            </DialogTrigger>
            <DialogContent
              title={t("kitchenSink.dialogTitle")}
              description={t("kitchenSink.dialogBody")}
              footer={
                <>
                  <DialogClose asChild>
                    <Button variant="secondary">{t("common.cancel")}</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button>{t("kitchenSink.dialogSave")}</Button>
                  </DialogClose>
                </>
              }
            >
              <TextField
                label={t("kitchenSink.dialogField")}
                defaultValue="Malabar Bakes website"
                autoComplete="off"
              />
            </DialogContent>
          </Dialog>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="secondary">{t("kitchenSink.openSheet")}</Button>
            </SheetTrigger>
            <SheetContent title={t("kitchenSink.sheetTitle")}>
              <p className="text-md text-fg-secondary">{t("kitchenSink.sheetBody")}</p>
            </SheetContent>
          </Sheet>
        </div>
      </Section>

      <Section id="ks-toasts" title={t("kitchenSink.toasts")}>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => toast({ title: t("kitchenSink.toastTitle") })}>
            {t("kitchenSink.showToast")}
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              toast({
                title: t("kitchenSink.errorToastTitle"),
                tone: "danger",
                action: { label: t("common.retry"), onClick: () => undefined },
              })
            }
          >
            {t("kitchenSink.showErrorToast")}
          </Button>
        </div>
      </Section>

      <Section id="ks-loading" title={t("kitchenSink.loading")}>
        <LoadingRegion label={t("projects.loadingLabel")} className="flex flex-col gap-2">
          <Skeleton className="h-(--size-row) w-full" />
          <Skeleton className="h-(--size-row) w-4/5" />
          <Skeleton className="h-(--size-row) w-3/5" />
        </LoadingRegion>
      </Section>

      <Section id="ks-empty" title={t("kitchenSink.empty")}>
        <EmptyState
          icon={<CheckSquareIcon />}
          heading={t("kitchenSink.emptyHeading")}
          body={t("kitchenSink.emptyBody")}
          actions={<Button size="compact">{t("kitchenSink.emptyAction")}</Button>}
        />
      </Section>

      <Section id="ks-palette" title={t("home.paletteHeading")}>
        <ul className="flex flex-wrap gap-2">
          {PALETTE.map((color) => (
            <li key={color}>
              <CategoryChip color={color}>{t(`palette.${color}` as MessageKey)}</CategoryChip>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
