"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useId } from "react";

import { useDataExport } from "@/client/data-export";
import { useCan } from "@/client/session";
import { useDemoControls } from "@/client/demo-controls";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ThemeSelect } from "@/components/ui/theme-select";
import { useToast } from "@/components/ui/toast";
import { useCommandState } from "@/lib/commands/commands";
import { useShortcutsEnabled } from "@/lib/commands/shortcuts-preference";
import { t } from "@/lib/i18n";
import { useDocumentTitle } from "@/lib/use-document-title";
import { AccountSection } from "@/features/account/account-section";
import { MembersSection } from "@/features/members/members-section";

import { LabelsSection } from "./labels-section";

/**
 * Workspace settings (LLD-frontend 4.8): on the server your account first (S58-10); then theme,
 * shortcuts, labels, then on the server downloading an export, and in the demo resetting its data.
 */
export function SettingsScreen() {
  useDocumentTitle([t("settings.title")]);
  const demo = useDemoControls();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <h1 className="text-xl font-semibold text-fg">{t("settings.title")}</h1>

      <AccountSection />

      <MembersSection />

      <section
        aria-labelledby="settings-appearance"
        className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
      >
        <h2 id="settings-appearance" className="text-lg font-semibold text-fg">
          {t("settings.appearance")}
        </h2>
        <p className="text-sm text-fg-secondary">{t("settings.themeHelp")}</p>
        <ThemeSelect />
      </section>

      <ShortcutsSection />

      <LabelsSection />

      <DataSection />

      {demo ? (
        <section
          aria-labelledby="settings-demo"
          className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
        >
          <h2 id="settings-demo" className="text-lg font-semibold text-fg">
            {t("settings.demoData")}
          </h2>
          <p className="max-w-(--width-reading) text-sm text-fg-secondary">
            {t("settings.demoDataBody")}
          </p>
          <ConfirmDialog
            trigger={<Button variant="secondary">{t("settings.reset")}</Button>}
            title={t("settings.resetConfirmTitle")}
            description={t("settings.resetConfirmBody")}
            confirmLabel={t("settings.resetConfirm")}
            onConfirm={async () => {
              await demo.resetData();
              await queryClient.resetQueries();
              toast({ title: t("settings.resetDone") });
            }}
          />
        </section>
      ) : null}
    </div>
  );
}

/** Hands a file made in the browser to the browser's download (S45-03). */
function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // After the download has started; revoking at once can cancel it in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function DataSection() {
  const dataExport = useDataExport();
  // Exports hold the whole workspace: owners and admins only (S61-09).
  const exports = useCan("export.run");
  if (!dataExport || !exports) return null;
  return (
    <section
      aria-labelledby="settings-data"
      className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="settings-data" className="text-lg font-semibold text-fg">
        {t("settings.data")}
      </h2>
      <p className="max-w-(--width-reading) text-sm text-fg-secondary">
        {t(dataExport.kind === "link" ? "settings.dataBody" : "settings.dataBodyDemo")}
      </p>
      {dataExport.kind === "link" ? (
        // A plain link: the browser saves the file as it streams, with the server's file name.
        <a href={dataExport.url} download className={buttonVariants({ variant: "secondary" })}>
          {t("settings.export")}
        </a>
      ) : (
        <Button
          variant="secondary"
          onClick={() => saveFile(dataExport.create(), dataExport.fileName())}
        >
          {t("settings.export")}
        </Button>
      )}
    </section>
  );
}

function ShortcutsSection() {
  const [enabled, setEnabled] = useShortcutsEnabled();
  const showShortcuts = useCommandState("show-shortcuts");
  const id = useId();
  return (
    <section
      aria-labelledby="settings-shortcuts"
      className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="settings-shortcuts" className="text-lg font-semibold text-fg">
        {t("settings.shortcuts")}
      </h2>
      <div className="flex items-start gap-2">
        <input
          id={id}
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          aria-describedby={`${id}-help`}
          className="mt-0.5 size-4 accent-(--accent)"
        />
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-sm font-medium text-fg">
            {t("settings.shortcutsToggle")}
          </label>
          <p id={`${id}-help`} className="text-sm text-fg-secondary">
            {t("settings.shortcutsHelp")}
          </p>
        </div>
      </div>
      <Button variant="secondary" size="compact" onClick={showShortcuts.run}>
        {t("shortcuts.showAll")}
      </Button>
    </section>
  );
}
