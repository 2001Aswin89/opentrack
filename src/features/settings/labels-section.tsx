"use client";

import { TrashIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useId, useRef, useState, type RefObject } from "react";

import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/ui/load-error";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { IconButton } from "@/components/ui/tooltip";
import {
  useCreateLabel,
  useDeleteLabel,
  useLabels,
  useUpdateLabel,
} from "@/features/tasks/queries";
import { t, tp } from "@/lib/i18n";
import { isAppError } from "@/shared/errors";
import { DEFAULT_LABEL_COLOR, paletteVar, type PaletteColor } from "@/shared/palette";
import { LABEL_NAME_MAX_LENGTH, type LabelListItem } from "@/shared/schemas/label";

const LOADING_ROWS = 3;

/**
 * The labels manager (LLD-frontend 4.8; TEST-PLAN S18): every workspace label with its colour and
 * how many tasks use it; rename in place, recolour, delete after a confirmation, and add new ones.
 */
export function LabelsSection() {
  const labels = useLabels({ counts: true });
  const newName = useRef<HTMLInputElement>(null);

  return (
    <section
      aria-labelledby="settings-labels"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="settings-labels" className="text-lg font-semibold text-fg">
        {t("settings.labels")}
      </h2>
      <p className="max-w-(--width-reading) text-sm text-fg-secondary">
        {t("settings.labelsHelp")}
      </p>
      {labels.isPending ? (
        <LoadingRegion label={t("settings.labelsLoading")} className="flex flex-col gap-3 py-1">
          {Array.from({ length: LOADING_ROWS }, (_, row) => (
            <Skeleton key={row} className="h-5 w-full" />
          ))}
        </LoadingRegion>
      ) : labels.isError ? (
        <LoadError error={labels.error} onRetry={() => labels.refetch()} />
      ) : labels.data.length === 0 ? (
        <p className="text-sm text-fg-muted">{t("settings.labelsEmpty")}</p>
      ) : (
        <ul aria-labelledby="settings-labels" className="flex flex-col">
          {labels.data.map((label) => (
            <LabelRow key={label.id} label={label} afterDelete={() => newName.current} />
          ))}
        </ul>
      )}
      <NewLabel inputRef={newName} />
    </section>
  );
}

function LabelRow({
  label,
  afterDelete,
}: {
  label: LabelListItem;
  /** Where focus goes once the row is gone. */
  afterDelete: () => HTMLElement | null;
}) {
  const update = useUpdateLabel();
  const remove = useDeleteLabel();
  const { toast } = useToast();
  const [draft, setDraft] = useState(label.name);
  const [seen, setSeen] = useState(label.name);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const count = label.taskCount ?? 0;

  // A new name saved here or elsewhere replaces the draft.
  if (label.name !== seen) {
    setSeen(label.name);
    setDraft(label.name);
  }

  const failed = (cause: unknown) => toast({ title: t(errorMessageKey(cause)), tone: "danger" });

  function saveName() {
    const name = draft.trim();
    if (name === label.name) {
      setDraft(label.name);
      setError(null);
      return;
    }
    if (!name) {
      setError(t("settings.labelNameRequired"));
      return;
    }
    update.mutate(
      { id: label.id, input: { name, version: label.version } },
      {
        onSuccess: () => setError(null),
        onError: (cause) => {
          if (isAppError(cause) && cause.code === "label_exists") {
            setError(t("errors.labelExists"));
          } else {
            setDraft(label.name);
            failed(cause);
          }
        },
      },
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border py-2 first:border-t-0">
      <ColorButton
        value={label.color}
        describe={(color) =>
          t("settings.labelColor", { name: label.name, color: t(`palette.${color}`) })
        }
        onChange={(color) =>
          update.mutate(
            { id: label.id, input: { color, version: label.version } },
            { onError: failed },
          )
        }
      />
      <input
        aria-label={t("settings.labelName", { name: label.name })}
        value={draft}
        maxLength={LABEL_NAME_MAX_LENGTH}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(null);
        }}
        onBlur={saveName}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            saveName();
          } else if (event.key === "Escape" && draft !== label.name) {
            event.preventDefault();
            setDraft(label.name);
            setError(null);
          }
        }}
        className="h-(--size-control-compact) min-w-0 flex-1 basis-40 rounded-control border border-transparent bg-transparent px-1.5 text-sm text-fg transition-feedback hover:border-border focus-visible:border-border-strong aria-invalid:border-danger"
      />
      <span className="text-xs whitespace-nowrap text-fg-muted tabular-nums">
        {tp("settings.labelTasks", count)}
      </span>
      <ConfirmDialog
        trigger={
          <IconButton
            label={t("settings.labelDelete", { name: label.name })}
            icon={<TrashIcon />}
          />
        }
        title={t("settings.labelDeleteTitle", { name: label.name })}
        description={
          count > 0 ? tp("settings.labelDeleteUsed", count) : t("settings.labelDeleteUnused")
        }
        confirmLabel={t("settings.labelDeleteConfirm")}
        returnFocusTo={afterDelete}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(label.id);
            toast({ title: t("settings.labelDeleted", { name: label.name }) });
          } catch (cause) {
            failed(cause);
          }
        }}
      />
      {error ? <FieldError id={errorId} message={error} /> : null}
    </li>
  );
}

function NewLabel({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const create = useCreateLabel();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [color, setColor] = useState<PaletteColor>(DEFAULT_LABEL_COLOR);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  function submit() {
    const wanted = name.trim();
    if (!wanted) {
      setError(t("settings.labelNameRequired"));
      return;
    }
    create.mutate(
      { name: wanted, color },
      {
        onSuccess: () => {
          setName("");
          setColor(DEFAULT_LABEL_COLOR);
          setError(null);
        },
        onError: (cause) => {
          if (isAppError(cause) && cause.code === "label_exists") setError(t("errors.labelExists"));
          else toast({ title: t(errorMessageKey(cause)), tone: "danger" });
        },
      },
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-wrap items-center gap-2 border-t border-border pt-3"
    >
      <ColorButton
        value={color}
        describe={(shown) => t("settings.newLabelColor", { color: t(`palette.${shown}`) })}
        onChange={setColor}
      />
      <Input
        ref={inputRef}
        name="label-name"
        aria-label={t("settings.newLabelName")}
        placeholder={t("settings.newLabelPlaceholder")}
        value={name}
        maxLength={LABEL_NAME_MAX_LENGTH}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setName(event.target.value);
          setError(null);
        }}
        className="h-(--size-control-compact) flex-1 basis-40 text-sm"
      />
      <Button type="submit" variant="secondary" size="compact" pending={create.isPending}>
        {t("settings.addLabel")}
      </Button>
      {error ? <FieldError id={errorId} message={error} /> : null}
    </form>
  );
}

/**
 * A colour swatch that opens the colour choices. The choice is saved when the popover closes, so
 * moving through the colours with the arrow keys saves once, not at every step.
 */
function ColorButton({
  value,
  describe,
  onChange,
}: {
  value: PaletteColor;
  /** The button's name for a colour, e.g. "Colour of label Admin: Red". */
  describe: (color: PaletteColor) => string;
  onChange: (color: PaletteColor) => void;
}) {
  const [draft, setDraft] = useState<PaletteColor | null>(null);
  const shown = draft ?? value;
  return (
    <Popover
      onOpenChange={(open) => {
        if (open) return;
        if (draft && draft !== value) onChange(draft);
        setDraft(null);
      }}
    >
      <PopoverTrigger
        aria-label={describe(shown)}
        className="inline-flex size-(--size-icon-button) shrink-0 items-center justify-center rounded-control transition-feedback hover:bg-surface-muted"
      >
        <span
          aria-hidden
          className="size-3.5 rounded-full"
          style={{ backgroundColor: paletteVar(shown, "dot") }}
        />
      </PopoverTrigger>
      <PopoverContent>
        <ColorPicker label={t("settings.labelColorLegend")} value={shown} onChange={setDraft} />
      </PopoverContent>
    </Popover>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex basis-full items-center gap-1.5 text-sm text-danger">
      <WarningCircleIcon aria-hidden className="size-4 shrink-0" />
      {message}
    </p>
  );
}
