"use client";

import { CaretDownIcon, PlusIcon, TagIcon, UserCircleIcon, XIcon } from "@phosphor-icons/react";
import { useId, useState, type ReactNode } from "react";

import { errorMessageKey } from "@/client/errors";
import { useMe } from "@/client/session";
import { CategoryChip } from "@/components/ui/category-chip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/components/ui/toast";
import { IconButton } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Status } from "@/shared/schemas/status";
import { PRIORITIES, type Priority } from "@/shared/schemas/task";

import { PriorityIcon, priorityName } from "./priority";
import { useCreateLabel, useLabels } from "./queries";
import { StatusIcon } from "./status-icon";

/** Field triggers look like quiet text until hovered (DESIGN.md 9, list row inline edits). */
export const fieldTriggerClass = cn(
  "inline-flex h-(--size-control-compact) max-w-full min-w-0 items-center gap-1.5 rounded-control px-1.5 text-sm text-fg-secondary",
  "hover:bg-surface-muted hover:text-fg disabled:pointer-events-none data-[state=open]:bg-surface-muted",
);

type MenuFieldProps<T extends string> = {
  /** Names the field and the task for screen readers, e.g. "Status of MBW-1". */
  label: string;
  value: T;
  options: { value: T; text: string; icon: ReactNode }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Show only the icon, with the text kept for screen readers (narrow list columns). */
  iconOnly?: boolean;
  /** Open the menu from code (a keyboard shortcut). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function MenuField<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  iconOnly,
  open,
  onOpenChange,
}: MenuFieldProps<T>) {
  const current = options.find((option) => option.value === value);
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={`${label}: ${current?.text ?? ""}`}
        className={fieldTriggerClass}
      >
        {current?.icon}
        <span className={cn("truncate", iconOnly && "sr-only")}>{current?.text}</span>
        {iconOnly ? null : <CaretDownIcon aria-hidden className="size-3 shrink-0 opacity-60" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.icon}
              {option.text}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function StatusField({
  label,
  statuses,
  value,
  onChange,
  disabled,
  open,
  onOpenChange,
}: {
  label: string;
  statuses: Status[];
  value: string;
  onChange: (statusId: string) => void;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <MenuField
      label={label}
      value={value}
      disabled={disabled}
      open={open}
      onOpenChange={onOpenChange}
      onChange={onChange}
      options={statuses.map((status) => ({
        value: status.id,
        text: status.name,
        icon: <StatusIcon category={status.category} />,
      }))}
    />
  );
}

export function PriorityField({
  label,
  value,
  onChange,
  disabled,
  iconOnly,
}: {
  label: string;
  value: number;
  onChange: (priority: Priority) => void;
  disabled?: boolean;
  iconOnly?: boolean;
}) {
  // Highest first, as in every priority list.
  const options = [...PRIORITIES].reverse().map((priority) => ({
    value: String(priority),
    text: t(priorityName(priority)),
    icon: <PriorityIcon priority={priority} />,
  }));
  return (
    <MenuField
      label={label}
      value={String(value)}
      disabled={disabled}
      iconOnly={iconOnly}
      onChange={(next) => onChange(Number(next) as Priority)}
      options={options}
    />
  );
}

const UNASSIGNED = "none";

export function AssigneeField({
  label,
  value,
  onChange,
  disabled,
  iconOnly,
}: {
  label: string;
  value: string | null;
  onChange: (assigneeId: string | null) => void;
  disabled?: boolean;
  iconOnly?: boolean;
}) {
  const me = useMe();
  return (
    <MenuField
      label={label}
      value={value ?? UNASSIGNED}
      disabled={disabled}
      iconOnly={iconOnly}
      onChange={(next) => onChange(next === UNASSIGNED ? null : next)}
      options={[
        {
          value: me.id,
          text: t("task.assignedToMe"),
          icon: (
            <UserCircleIcon aria-hidden weight="fill" className="size-4 shrink-0 text-accent" />
          ),
        },
        {
          value: UNASSIGNED,
          text: t("task.unassigned"),
          icon: <UserCircleIcon aria-hidden className="size-4 shrink-0 text-fg-muted" />,
        },
      ]}
    />
  );
}

export function DueDateField({
  label,
  value,
  onChange,
  overdue,
  disabled,
}: {
  label: string;
  value: string | null;
  onChange: (dueDate: string | null) => void;
  overdue: boolean;
  disabled?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <input
        type="date"
        aria-label={label}
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value || null)}
        className={cn(
          "h-(--size-control-compact) rounded-control border border-transparent bg-transparent px-1.5 text-sm",
          "hover:border-border focus-visible:border-border-strong disabled:opacity-(--opacity-disabled)",
          value ? (overdue ? "text-danger" : "text-fg-secondary") : "text-fg-muted",
        )}
      />
      {value && !disabled ? (
        <IconButton
          label={t("task.clearDueDate")}
          icon={<XIcon />}
          className="size-(--size-control-compact)"
          onClick={() => onChange(null)}
        />
      ) : null}
    </span>
  );
}

/**
 * Pick labels, or create one by typing a new name (LLD-frontend 4.5). Names are unique ignoring
 * case, so typing an existing name offers that label instead of creating a duplicate.
 */
export function LabelsField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string[];
  onChange: (labelIds: string[]) => void;
  disabled?: boolean;
}) {
  const labels = useLabels();
  const create = useCreateLabel();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const inputId = useId();
  const all = labels.data ?? [];
  const selected = all.filter((item) => value.includes(item.id));
  const wanted = query.trim();
  const matches = all.filter((item) =>
    item.name.toLocaleLowerCase().includes(wanted.toLocaleLowerCase()),
  );
  const exists = all.some((item) => item.name.toLocaleLowerCase() === wanted.toLocaleLowerCase());

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  async function createLabel() {
    try {
      const created = await create.mutateAsync({ name: wanted });
      onChange([...value, created.id]);
      setQuery("");
    } catch (error) {
      toast({ title: t(errorMessageKey(error)), tone: "danger" });
    }
  }

  return (
    <Popover onOpenChange={() => setQuery("")}>
      <PopoverTrigger
        disabled={disabled}
        aria-label={`${label}: ${selected.map((item) => item.name).join(", ") || t("task.noLabels")}`}
        className={cn(fieldTriggerClass, "h-auto min-h-(--size-control-compact) flex-wrap py-1")}
      >
        {selected.length === 0 ? (
          <>
            <TagIcon aria-hidden className="size-4 shrink-0" />
            {t("task.addLabels")}
          </>
        ) : (
          selected.map((item) => (
            <CategoryChip key={item.id} color={item.color}>
              {item.name}
            </CategoryChip>
          ))
        )}
      </PopoverTrigger>
      <PopoverContent aria-label={label}>
        <label htmlFor={inputId} className="sr-only">
          {t("task.findLabel")}
        </label>
        <input
          id={inputId}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && wanted && !exists) {
              event.preventDefault();
              void createLabel();
            }
          }}
          placeholder={t("task.findLabelPlaceholder")}
          autoComplete="off"
          className="mb-1 h-(--size-control) w-full rounded-control border border-border-strong bg-surface px-2.5 text-sm text-fg placeholder:text-fg-muted"
        />
        <ul className="flex max-h-64 flex-col overflow-y-auto overscroll-contain">
          {matches.map((item) => (
            <li key={item.id}>
              <label className="flex min-h-(--size-control) cursor-pointer items-center gap-2 rounded-chip px-2 text-sm text-fg hover:bg-surface-muted">
                <input
                  type="checkbox"
                  checked={value.includes(item.id)}
                  onChange={() => toggle(item.id)}
                  className="size-4 accent-(--accent)"
                />
                <CategoryChip color={item.color}>{item.name}</CategoryChip>
              </label>
            </li>
          ))}
        </ul>
        {wanted && !exists ? (
          <button
            type="button"
            onClick={() => void createLabel()}
            disabled={create.isPending}
            className="mt-1 flex min-h-(--size-control) w-full items-center gap-2 rounded-chip px-2 text-start text-sm text-fg hover:bg-surface-muted"
          >
            <PlusIcon aria-hidden className="size-4 shrink-0" />
            {t("task.createLabel", { name: wanted })}
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
