"use client";

import {
  BookmarkSimpleIcon,
  CaretDownIcon,
  CheckIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { ListState } from "@/lib/nav/list-state";
import { SAVED_VIEWS_MAX, SAVED_VIEW_NAME_MAX_LENGTH } from "@/shared/schemas/saved-view";

import { applyView, useSavedViews, viewSearch } from "./saved-views";

/**
 * Views (TEST-PLAN S59-02 to S59-05): the project's saved filters, sort and grouping. Choosing one
 * applies it; the button names the view in use; Save view names what is on screen now.
 */
export function ViewsMenu({
  projectId,
  state,
  onStateChange,
}: {
  projectId: string;
  state: ListState;
  onStateChange: (next: ListState) => void;
}) {
  const saved = useSavedViews(projectId);
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const current = viewSearch(state);
  const active = saved.views.find((view) => view.search === current);
  // The default list: nothing filtered, sorted or grouped, so nothing worth a name.
  const nothingToSave = current === "";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "inline-flex h-(--size-control-compact) max-w-full items-center gap-1.5 rounded-control border px-2.5 text-sm",
            "transition-feedback hover:bg-surface-muted data-[state=open]:bg-surface-muted",
            active
              ? "border-accent bg-accent-subtle text-accent-strong"
              : "border-border-strong bg-surface text-fg-secondary",
          )}
        >
          <BookmarkSimpleIcon aria-hidden className="size-4 shrink-0" />
          <span className="truncate">
            {active ? t("views.current", { name: active.name }) : t("views.open")}
          </span>
          <CaretDownIcon aria-hidden className="size-3 shrink-0 opacity-60" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 max-w-(--width-column-max)">
          {saved.views.length === 0 ? (
            <p className="max-w-64 px-2 py-1.5 text-sm text-fg-muted">{t("views.empty")}</p>
          ) : (
            <>
              <DropdownMenuLabel>{t("views.label")}</DropdownMenuLabel>
              {saved.views.map((view) => (
                <DropdownMenuItem
                  key={view.id}
                  onSelect={() => onStateChange(applyView(view, state))}
                  className="ps-7"
                >
                  {view === active ? (
                    <CheckIcon aria-hidden className="absolute start-2 size-4" />
                  ) : null}
                  <span className="truncate">{view.name}</span>
                </DropdownMenuItem>
              ))}
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={nothingToSave || (saved.full && !active)}
            onSelect={() => setSaving(true)}
          >
            <PlusIcon aria-hidden className="size-4" />
            {t("views.save")}
          </DropdownMenuItem>
          {nothingToSave ? (
            <p className="max-w-64 px-2 pb-1.5 text-xs text-fg-muted">{t("views.saveHint")}</p>
          ) : saved.full && !active ? (
            <p className="max-w-64 px-2 pb-1.5 text-xs text-fg-muted">
              {t("views.full", { max: SAVED_VIEWS_MAX })}
            </p>
          ) : null}
          {active ? (
            <DropdownMenuItem
              onSelect={() => {
                saved.remove(active.id);
                toast({ title: t("views.deleted", { name: active.name }) });
              }}
            >
              <TrashIcon aria-hidden className="size-4" />
              {t("views.delete", { name: active.name })}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={saving} onOpenChange={setSaving}>
        <DialogContent title={t("views.saveTitle")} className="max-w-md">
          {/* Mounted only while open, so the name starts empty every time. */}
          <SaveViewForm
            onCancel={() => setSaving(false)}
            onSave={(name) => {
              saved.save(name, state);
              setSaving(false);
              toast({ title: t("views.saved", { name: name.trim() }) });
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SaveViewForm({
  onSave,
  onCancel,
}: {
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t("views.nameRequired"));
      return;
    }
    onSave(name);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label={t("views.name")}
        helper={t("views.nameHelp")}
        autoComplete="off"
        autoFocus
        maxLength={SAVED_VIEW_NAME_MAX_LENGTH}
        value={name}
        error={error}
        onChange={(event) => {
          setName(event.target.value);
          setError(undefined);
        }}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit">{t("views.saveSubmit")}</Button>
      </div>
    </form>
  );
}
