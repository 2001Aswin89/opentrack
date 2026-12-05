"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { useRef, useState, type MouseEvent } from "react";

import type { ProjectWithStatuses } from "@/client/repositories";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatCalendarDate } from "@/lib/format";
import { NavLink, useNavigation } from "@/lib/nav/context";
import { listStateToSearch, type ListState } from "@/lib/nav/list-state";
import type { ProjectView, Route, SearchInit } from "@/lib/nav/routes";
import { t } from "@/lib/i18n";
import type { Task } from "@/shared/schemas/task";

import { priorityName } from "../priority";
import { StatusIcon } from "../status-icon";
import { TaskCard } from "../task-card";
import { useDeleteTask } from "../use-delete-task";

export type CardMoves = {
  /** Move to the end of another status's column. */
  toStatus: (statusId: string) => void;
  up?: () => void;
  down?: () => void;
};

/** "WEB-12, Title, status In progress, priority High, due 3 Nov" (LLD-frontend 4.4). */
export function cardName(task: Task, statusName: string, today: string): string {
  const parts = {
    key: task.key,
    title: task.title,
    status: statusName,
    priority: t(priorityName(task.priority)),
  };
  return task.dueDate
    ? t("board.cardNameDue", { ...parts, due: formatCalendarDate(task.dueDate, today) })
    : t("board.cardName", parts);
}

/**
 * A board card (DESIGN.md 9): the card itself is one link to the task, so click and Enter open
 * it and Ctrl/Cmd+click opens a new tab; Space picks it up to move it with the arrow keys. The
 * "Move" menu sits beside the link, never inside it, as the non-drag way to move (LLD 6.2).
 */
export function BoardCard({
  task,
  project,
  view,
  state,
  today,
  done,
  disabled,
  moves,
  reducedMotion,
  wasDragging,
}: {
  task: Task;
  project: ProjectWithStatuses;
  view: ProjectView | undefined;
  state: ListState;
  today: string;
  done: boolean;
  /** Archived projects: no dragging and no moves. */
  disabled: boolean;
  moves: CardMoves;
  reducedMotion: boolean;
  /** True right after a drag ends, so the click that ends a drag does not open the task. */
  wasDragging: () => boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, data: { statusId: task.statusId }, disabled });
  const status = project.statuses.find((s) => s.id === task.statusId);
  const name = cardName(task, status?.name ?? "", today);

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition: reducedMotion ? undefined : transition,
      }}
      className={cn(
        "relative",
        // The gap left behind while the card is lifted (DESIGN.md 9).
        isDragging && "rounded-card border border-dashed border-border [&>*]:invisible",
      )}
    >
      <NavLink
        ref={setActivatorNodeRef}
        to={{ name: "project", key: project.key, view }}
        search={listStateToSearch({ ...state, task: task.key })}
        data-task-link={task.key}
        aria-label={name}
        // The whole title on hover; the card shows two lines (S20-11).
        title={task.title}
        aria-describedby={disabled ? undefined : attributes["aria-describedby"]}
        aria-roledescription={disabled ? undefined : t("board.cardRole")}
        aria-current={state.task === task.key ? "true" : undefined}
        draggable={false}
        {...(disabled ? {} : listeners)}
        onClickCapture={(event: MouseEvent<HTMLAnchorElement>) => {
          // Only a pointer click can be the end of a drag; Enter (detail 0) always opens.
          if (event.detail > 0 && wasDragging()) event.preventDefault();
        }}
        className={cn(
          "block rounded-card outline-offset-2 [touch-action:manipulation]",
          state.task === task.key && "[&>div]:bg-accent-subtle",
        )}
      >
        <TaskCard task={task} today={today} done={done} />
      </NavLink>
      {disabled ? null : (
        <CardMenu
          task={task}
          project={project}
          moves={moves}
          link={{
            to: { name: "project", key: project.key, view },
            search: listStateToSearch({ ...state, task: task.key }),
          }}
        />
      )}
    </li>
  );
}

/**
 * The card's menu (S20-12): open the task, copy its link, move it without dragging, delete it.
 * Delete asks first and offers Undo, as from the task itself.
 */
function CardMenu({
  task,
  project,
  moves,
  link,
}: {
  task: Task;
  project: ProjectWithStatuses;
  moves: CardMoves;
  link: { to: Route; search: SearchInit };
}) {
  const navigation = useNavigation();
  const deleteTask = useDeleteTask();
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Open waits for the menu to close; focus then belongs to the task, not this menu's button.
  const opening = useRef(false);

  async function copyLink() {
    const url = new URL(navigation.href(link.to, link.search), window.location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: t("board.linkCopied", { key: task.key }) });
    } catch {
      toast({ title: t("board.linkNotCopied"), tone: "danger" });
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          aria-label={t("board.cardMenu", { key: task.key })}
          className="absolute end-1.5 top-1.5 inline-flex size-(--size-icon-button) items-center justify-center rounded-control text-fg-muted transition-feedback hover:bg-surface-muted hover:text-fg data-[state=open]:bg-surface-muted"
        >
          <DotsThreeIcon aria-hidden weight="bold" className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={(event) => {
            if (!opening.current) return;
            opening.current = false;
            // Opened once the menu has gone, so the drawer that opens keeps focus.
            event.preventDefault();
            navigation.navigate(link.to, { search: link.search });
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              opening.current = true;
            }}
          >
            {t("board.open")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void copyLink()}>
            {t("board.copyLink")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t("board.moveTo")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={task.statusId}
            onValueChange={(statusId) => {
              if (statusId !== task.statusId) moves.toStatus(statusId);
            }}
          >
            {project.statuses.map((status) => (
              <DropdownMenuRadioItem key={status.id} value={status.id}>
                <StatusIcon category={status.category} />
                {status.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!moves.up} onSelect={() => moves.up?.()}>
            {t("board.moveUp")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!moves.down} onSelect={() => moves.down?.()}>
            {t("board.moveDown")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-danger" onSelect={() => setConfirming(true)}>
            {t("drawer.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("drawer.deleteTitle", { key: task.key })}
        description={t("drawer.deleteBody")}
        confirmLabel={t("drawer.deleteConfirm")}
        // The card goes away with the task, so focus moves to the board.
        returnFocusTo={() => trigger.current?.closest<HTMLElement>("[role='region']") ?? null}
        onConfirm={async () => {
          try {
            await deleteTask(task);
          } catch {
            // The notification has said why.
          }
        }}
      />
    </>
  );
}
