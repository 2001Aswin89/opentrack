"use client";

import {
  CalendarBlankIcon,
  CaretDownIcon,
  PlusIcon,
  RepeatIcon,
  TagIcon,
  UserCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { errorMessageKey } from "@/client/errors";
import { useMe } from "@/client/session";
import { useMembers } from "@/features/members/queries";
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
import { REPEATS, type Repeat } from "@/shared/domain/repeat";
import { PRIORITIES, type Priority } from "@/shared/schemas/task";

import { DueDate, dueDateText } from "./due-date";
import { PriorityIcon, priorityName } from "./priority";
import { repeatName } from "./repeat";
import { useCreateLabel, useLabels } from "./queries";
import { StatusIcon } from "./status-icon";

/** Field triggers look like quiet text until hovered (DESIGN.md 9, list row inline edits). */
export const fieldTriggerClass = cn(
  "inline-flex h-(--size-control-compact) max-w-full min-w-0 items-center gap-1.5 rounded-control px-1.5 text-sm text-fg-secondary",
  "transition-feedback hover:bg-surface-muted hover:text-fg disabled:pointer-events-none data-[state=open]:bg-surface-muted",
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
  /** Icon only while the list is narrow, icon and text from the 672 px container size. */
  compact?: boolean;
  /**
   * Mount the menu on first use (list rows, docs/PERFORMANCE.md): until then the trigger is a
   * plain button that looks and reads the same, which keeps a long list fast to show.
   */
  lazy?: boolean;
  /** Open the menu from code (a keyboard shortcut). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const OPEN_KEYS = ["Enter", " ", "ArrowDown", "ArrowUp"];

function MenuField<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  iconOnly,
  compact,
  lazy = false,
  open,
  onOpenChange,
}: MenuFieldProps<T>) {
  const current = options.find((option) => option.value === value);
  const [woken, setWoken] = useState<"pointer" | "keyboard" | null>(null);
  const [innerOpen, setInnerOpen] = useState(false);
  const isOpen = open ?? innerOpen;
  const trigger = useRef<HTMLButtonElement>(null);

  // Woken from the keyboard, the menu mounts after the key press, so it is moved to its first
  // item here (Radix does this itself for menus it opens from the keyboard).
  useEffect(() => {
    if (woken !== "keyboard" || !isOpen) return;
    const frame = requestAnimationFrame(() => {
      const menu = trigger.current?.getAttribute("aria-controls");
      const first = menu
        ? document.getElementById(menu)?.querySelector<HTMLElement>("[role^='menuitem']")
        : null;
      first?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [woken, isOpen]);
  const setOpen = (next: boolean) => {
    setInnerOpen(next);
    onOpenChange?.(next);
  };

  const face = (
    <>
      {current?.icon}
      <span
        className={cn("truncate", iconOnly && "sr-only", compact && "sr-only @2xl:not-sr-only")}
      >
        {current?.text}
      </span>
      {iconOnly ? null : (
        <CaretDownIcon
          aria-hidden
          className={cn("size-3 shrink-0 opacity-60", compact && "hidden @2xl:inline")}
        />
      )}
    </>
  );
  const name = `${label}: ${current?.text ?? ""}`;

  if (lazy && !woken && !isOpen) {
    const wake = (by: "pointer" | "keyboard") => {
      setWoken(by);
      setOpen(true);
    };
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={name}
        aria-haspopup="menu"
        aria-expanded={false}
        data-state="closed"
        className={fieldTriggerClass}
        onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
          if (event.button !== 0 || event.ctrlKey) return;
          event.preventDefault();
          wake("pointer");
        }}
        onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
          if (!OPEN_KEYS.includes(event.key)) return;
          event.preventDefault();
          wake("keyboard");
        }}
      >
        {face}
      </button>
    );
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        ref={trigger}
        disabled={disabled}
        aria-label={name}
        className={fieldTriggerClass}
      >
        {face}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        onCloseAutoFocus={() => setWoken((was) => (was ? "pointer" : was))}
      >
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
  lazy,
  open,
  onOpenChange,
}: {
  label: string;
  statuses: Status[];
  value: string;
  onChange: (statusId: string) => void;
  disabled?: boolean;
  lazy?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <MenuField
      label={label}
      value={value}
      disabled={disabled}
      lazy={lazy}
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
  compact,
  lazy,
}: {
  label: string;
  value: number;
  onChange: (priority: Priority) => void;
  disabled?: boolean;
  iconOnly?: boolean;
  compact?: boolean;
  lazy?: boolean;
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
      compact={compact}
      lazy={lazy}
      onChange={(next) => onChange(Number(next) as Priority)}
      options={options}
    />
  );
}

const NO_REPEAT = "none";

/** How often the task comes back (S53-06); completing a repeating task adds the next one. */
export function RepeatField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: Repeat | null;
  onChange: (repeat: Repeat | null) => void;
  disabled?: boolean;
}) {
  const options = [NO_REPEAT, ...REPEATS].map((repeat) => ({
    value: repeat,
    text: t(repeatName(repeat === NO_REPEAT ? null : repeat)),
    icon: (
      <RepeatIcon
        aria-hidden
        className={cn("size-4", repeat === NO_REPEAT ? "text-fg-muted" : "text-fg-secondary")}
      />
    ),
  }));
  return (
    <MenuField
      label={label}
      value={value ?? NO_REPEAT}
      disabled={disabled}
      onChange={(next) => onChange(next === NO_REPEAT ? null : (next as Repeat))}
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
  lazy,
}: {
  label: string;
  value: string | null;
  onChange: (assigneeId: string | null) => void;
  disabled?: boolean;
  iconOnly?: boolean;
  lazy?: boolean;
}) {
  const me = useMe();
  const members = useMembers().data ?? [];
  const person = <UserCircleIcon aria-hidden className="size-4 shrink-0 text-fg-secondary" />;
  const others = members.filter((member) => member.id !== me.id);
  // Someone who has left still shows on the tasks they had, until those are reassigned.
  const gone = value !== null && value !== me.id && !others.some((member) => member.id === value);
  return (
    <MenuField
      label={label}
      value={value ?? UNASSIGNED}
      disabled={disabled}
      iconOnly={iconOnly}
      lazy={lazy}
      onChange={(next) => onChange(next === UNASSIGNED ? null : next)}
      options={[
        {
          value: me.id,
          text: t("task.assignedToMe"),
          icon: (
            <UserCircleIcon aria-hidden weight="fill" className="size-4 shrink-0 text-accent" />
          ),
        },
        // The workspace's other people (S61-07), by name.
        ...others.map((member) => ({ value: member.id, text: member.name, icon: person })),
        ...(gone ? [{ value, text: t("task.formerMember"), icon: person }] : []),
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
  lazy,
}: {
  label: string;
  value: string | null;
  onChange: (dueDate: string | null) => void;
  overdue: boolean;
  disabled?: boolean;
  /**
   * For list rows: the date shows as it does elsewhere in the app (red when overdue, amber when
   * due soon) on a light button that becomes the date field when used, so a page of rows mounts
   * no date fields, which cost more than the rest of a row (docs/PERFORMANCE.md).
   */
  lazy?: {
    today: string;
    done: boolean;
    /** Shown beside the icon when there is no date (the drawer); rows show the icon only. */
    emptyText?: string;
  };
}) {
  const [woken, setWoken] = useState<"pointer" | "keyboard" | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Woken, the field takes focus; a click also opens its calendar where the browser has one.
  useEffect(() => {
    const field = input.current;
    if (!woken || !field) return;
    field.focus();
    if (woken !== "pointer") return;
    try {
      field.showPicker();
    } catch {
      // No picker here, or the click no longer counts as the user's: the field is focused anyway.
    }
  }, [woken]);

  const look = cn(
    "h-(--size-control-compact) rounded-control border border-transparent bg-transparent px-1.5 text-sm",
    "transition-feedback hover:border-border focus-visible:border-border-strong disabled:opacity-(--opacity-disabled)",
    value ? (overdue ? "text-danger" : "text-fg-secondary") : "text-fg-muted",
  );

  if (lazy && !woken) {
    const spoken = value ? dueDateText(value, lazy.today, lazy.done) : t("task.noDueDate");
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label}: ${spoken}`}
        onClick={(event) => setWoken(event.detail > 0 ? "pointer" : "keyboard")}
        className={cn(look, "inline-flex items-center")}
      >
        {value ? (
          <DueDate date={value} today={lazy.today} done={lazy.done} />
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <CalendarBlankIcon aria-hidden className="size-3.5 shrink-0 opacity-60" />
            {lazy.emptyText}
          </span>
        )}
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-0.5">
      <input
        ref={input}
        type="date"
        aria-label={label}
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value || null)}
        className={look}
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
  // Creating waits for the save; labels ticked meanwhile must not be lost when it finishes.
  const latestValue = useRef(value);
  useEffect(() => {
    latestValue.current = value;
  });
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
      onChange([...latestValue.current, created.id]);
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
              <label className="flex min-h-(--size-control) cursor-pointer items-center gap-2 rounded-chip px-2 text-sm text-fg transition-feedback hover:bg-surface-muted">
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
            className="mt-1 flex min-h-(--size-control) w-full items-center gap-2 rounded-chip px-2 text-start text-sm text-fg transition-feedback hover:bg-surface-muted"
          >
            <PlusIcon aria-hidden className="size-4 shrink-0" />
            {t("task.createLabel", { name: wanted })}
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
