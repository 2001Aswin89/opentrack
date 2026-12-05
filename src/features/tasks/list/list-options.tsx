"use client";

import { CaretDownIcon, ColumnsIcon, StackIcon } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LIST_GROUPS, type ListGroup, type ListState } from "@/lib/nav/list-state";
import { t, type MessageKey } from "@/lib/i18n";

import { LIST_COLUMNS, useHiddenColumns, type ListColumn } from "./list-columns";

const GROUP_NAMES: Record<ListGroup, MessageKey> = {
  status: "list.groupStatus",
  priority: "list.groupPriority",
  none: "list.groupNone",
};

const COLUMN_NAMES: Record<ListColumn, MessageKey> = {
  key: "list.key",
  status: "task.status",
  priority: "task.priorityLabel",
  assignee: "task.assignee",
  due: "task.dueDate",
  updated: "list.updated",
};

/** Group by and Columns: how the list is laid out (S11-01, S11-05). */
export function ListOptions({
  state,
  onStateChange,
  hidden,
  setShown,
}: {
  state: ListState;
  onStateChange: (next: ListState) => void;
  hidden: ReadonlySet<ListColumn>;
  setShown: (column: ListColumn, show: boolean) => void;
}) {
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="compact">
            <StackIcon aria-hidden className="size-4" />
            {t("list.groupBy", { group: t(GROUP_NAMES[state.group]) })}
            <CaretDownIcon aria-hidden className="size-3.5 text-fg-muted" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>{t("list.groupByLabel")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={state.group}
            onValueChange={(value) => {
              const group = LIST_GROUPS.find((option) => option === value);
              if (group) onStateChange({ ...state, group, collapsed: [] });
            }}
          >
            {LIST_GROUPS.map((group) => (
              <DropdownMenuRadioItem key={group} value={group}>
                {t(GROUP_NAMES[group])}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="compact">
            <ColumnsIcon aria-hidden className="size-4" />
            {t("list.columns")}
            <CaretDownIcon aria-hidden className="size-3.5 text-fg-muted" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>{t("list.columnsLabel")}</DropdownMenuLabel>
          {LIST_COLUMNS.map((column) => (
            <DropdownMenuCheckboxItem
              key={column}
              checked={!hidden.has(column)}
              onCheckedChange={(checked) => setShown(column, checked === true)}
            >
              {t(COLUMN_NAMES[column])}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** The list's view options with their stored column choice, for places outside the list (S17-01). */
export function ListViewOptions({
  projectId,
  state,
  onStateChange,
}: {
  projectId: string;
  state: ListState;
  onStateChange: (next: ListState) => void;
}) {
  const [hidden, setShown] = useHiddenColumns(projectId);
  return (
    <ListOptions state={state} onStateChange={onStateChange} hidden={hidden} setShown={setShown} />
  );
}
