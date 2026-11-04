"use client";

import { CopyIcon, LinkIcon, TrashIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useId, useState, type ReactNode, type RefObject } from "react";

import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRegion } from "@/components/ui/skeleton";
import { IconButton } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { useRoute } from "@/lib/nav/context";
import type { ListState } from "@/lib/nav/list-state";
import type { ProjectView } from "@/lib/nav/routes";
import { t } from "@/lib/i18n";
import { useCommand } from "@/lib/commands/commands";
import { useToday } from "@/lib/use-today";
import { isAppError } from "@/shared/errors";
import { TASK_TITLE_MAX_LENGTH, type Task } from "@/shared/schemas/task";

import {
  AssigneeField,
  DueDateField,
  LabelsField,
  PriorityField,
  RepeatField,
  StatusField,
} from "../fields";
import { useCopyTaskLink } from "../copy-task-link";
import { useTask } from "../queries";
import { useDeleteTask } from "../use-delete-task";
import { useDuplicateTask } from "../use-duplicate-task";
import { DrawerSkeleton } from "../task-skeletons";
import { useTaskEdit } from "../use-task-edit";
import { CommentsSection } from "../comments/comments-section";

import { DescriptionField } from "./description-field";
import { History } from "./history";
import { Subtasks } from "./subtasks";
import { useTextAutosave, type SaveState } from "./use-text-autosave";

type DetailsProps = {
  project: ProjectWithStatuses;
  taskKey: string;
  view: ProjectView | undefined;
  state: ListState;
  /** Closes the drawer. */
  onClose: () => void;
  /** Set to this drawer's close request, which first checks for unsaved edits. */
  closeRequestRef: RefObject<() => void>;
};

/** The drawer's content: loads the task by key, then shows it (LLD-frontend 4.5). */
export function TaskDetails(props: DetailsProps) {
  const task = useTask(props.taskKey);
  const { closeRequestRef, onClose } = props;

  useEffect(() => {
    if (!task.data) closeRequestRef.current = onClose;
  }, [closeRequestRef, onClose, task.data]);

  if (task.isPending) {
    return (
      <Frame {...props}>
        <LoadingRegion label={t("drawer.loading")}>
          <DrawerSkeleton />
        </LoadingRegion>
      </Frame>
    );
  }
  if (task.isError) {
    return (
      <Frame {...props}>
        {isAppError(task.error, "not_found") ? (
          <div className="flex flex-col gap-1">
            <p className="text-lg font-semibold text-fg">{t("drawer.notFoundHeading")}</p>
            <p className="text-sm text-fg-secondary">
              {t("drawer.notFoundBody", { key: props.taskKey })}
            </p>
          </div>
        ) : (
          <LoadError error={task.error} onRetry={() => task.refetch()} />
        )}
      </Frame>
    );
  }
  return <LoadedTask {...props} task={task.data} />;
}

/** Header with the key and the close button, around any drawer content. */
function Frame({
  taskKey,
  closeRequestRef,
  status,
  copyable = false,
  children,
}: DetailsProps & { status?: ReactNode; copyable?: boolean; children: ReactNode }) {
  const route = useRoute();
  const copyTaskLink = useCopyTaskLink();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-(--size-topbar) shrink-0 items-center gap-3 border-b border-border px-4">
        {/* The drawer's accessible name comes from its container (dialog title or aside heading). */}
        <span aria-hidden className="font-mono text-sm text-fg-muted" translate="no">
          {taskKey}
        </span>
        <div className="min-w-0 flex-1">{status}</div>
        {/* The task on this page, without the list's filters, to share (S49-01). */}
        {copyable ? (
          <IconButton
            label={t("drawer.copyLink", { key: taskKey })}
            icon={<LinkIcon />}
            onClick={() => void copyTaskLink(taskKey, route, { task: taskKey })}
          />
        ) : null}
        <IconButton
          label={t("drawer.close")}
          icon={<XIcon />}
          onClick={() => closeRequestRef.current()}
        />
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">{children}</div>
    </div>
  );
}

const SAVE_TEXT: Partial<Record<SaveState, Parameters<typeof t>[0]>> = {
  saving: "drawer.saving",
  saved: "drawer.saved",
};

function LoadedTask(props: DetailsProps & { task: Task }) {
  const { project, task, view, state, onClose, closeRequestRef } = props;
  const today = useToday();
  const text = useTextAutosave(task);
  const edit = useTaskEdit(task);
  const deleteTask = useDeleteTask();
  const duplicate = useDuplicateTask();
  const [titleError, setTitleError] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // `s` opens the status menu (LLD-frontend 6.2).
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const fieldId = useId();
  const readOnly = project.archivedAt !== null;
  useCommand("change-status", () => setStatusMenuOpen(true), !readOnly);
  const status = project.statuses.find((s) => s.id === edit.statusId);
  const failed = text.state === "error" || text.state === "conflict";

  // Closing saves a waiting description; a failed save asks before its edit is lost.
  const requestClose = () => {
    if (failed) {
      setConfirmDiscard(true);
      return;
    }
    text.flushDescription();
    onClose();
  };
  useEffect(() => {
    closeRequestRef.current = requestClose;
  });

  const commitTitle = () => {
    const ok = text.commitTitle();
    setTitleError(!ok);
    return ok;
  };

  const saveText = SAVE_TEXT[text.state];
  const statusLine = (
    <p aria-live="polite" className="truncate text-xs text-fg-muted">
      {saveText ? t(saveText) : ""}
    </p>
  );

  const property = (label: string, control: ReactNode) => (
    <>
      <dt className="py-1 text-sm text-fg-muted">{label}</dt>
      <dd className="min-w-0">{control}</dd>
    </>
  );

  return (
    <Frame {...props} status={statusLine} copyable>
      <div className="flex flex-col gap-6">
        {readOnly ? (
          <p
            role="status"
            className="rounded-card bg-surface-muted px-3 py-2 text-sm text-fg-secondary"
          >
            {t("project.archivedNotice")}
          </p>
        ) : null}

        {failed ? (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-card border border-danger px-3 py-2 text-sm text-fg"
          >
            <p className="flex items-center gap-2">
              <WarningCircleIcon aria-hidden className="size-4 shrink-0 text-danger" />
              {t(text.state === "conflict" ? "drawer.conflict" : "drawer.saveFailed")}
            </p>
            <div className="flex flex-wrap gap-2">
              {text.state === "conflict" ? (
                <Button variant="secondary" size="compact" onClick={() => void text.reload()}>
                  {t("drawer.reload")}
                </Button>
              ) : null}
              <Button variant="secondary" size="compact" onClick={() => void text.keepMine()}>
                {t(text.state === "conflict" ? "drawer.keepMine" : "common.retry")}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-1">
          <label htmlFor={`${fieldId}-title`} className="sr-only">
            {t("drawer.titleLabel")}
          </label>
          <textarea
            id={`${fieldId}-title`}
            rows={1}
            maxLength={TASK_TITLE_MAX_LENGTH}
            value={text.title}
            readOnly={readOnly}
            aria-invalid={titleError || undefined}
            data-escape-handled={text.title !== task.title ? "true" : undefined}
            aria-describedby={titleError ? `${fieldId}-title-error` : undefined}
            onChange={(event) => {
              text.changeTitle(event.target.value.replace(/\n/g, " "));
              setTitleError(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (commitTitle()) event.currentTarget.blur();
              }
              if (event.key === "Escape" && text.title !== task.title) {
                // Undo the edit instead of closing the drawer.
                event.stopPropagation();
                text.resetTitle();
                setTitleError(false);
              }
            }}
            onBlur={() => {
              if (!commitTitle()) {
                text.resetTitle();
                setTitleError(false);
              }
            }}
            className={cn(
              "w-full resize-none rounded-control border border-transparent bg-transparent px-1.5 py-1 text-xl font-semibold text-fg [field-sizing:content]",
              "transition-feedback hover:border-border focus-visible:border-border-strong aria-invalid:border-danger",
            )}
          />
          {titleError ? (
            <p id={`${fieldId}-title-error`} className="px-1.5 text-sm text-danger">
              {t("drawer.titleRequired")}
            </p>
          ) : null}
        </div>

        <dl className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
          {property(
            t("task.status"),
            <StatusField
              label={t("task.status")}
              statuses={project.statuses}
              value={edit.statusId}
              disabled={readOnly}
              onChange={(statusId) => edit.change({ statusId })}
              open={statusMenuOpen}
              onOpenChange={setStatusMenuOpen}
            />,
          )}
          {property(
            t("task.priorityLabel"),
            <PriorityField
              label={t("task.priorityLabel")}
              value={edit.priority}
              disabled={readOnly}
              onChange={(priority) => edit.change({ priority })}
            />,
          )}
          {property(
            t("task.assignee"),
            <AssigneeField
              label={t("task.assignee")}
              value={edit.assigneeId}
              disabled={readOnly}
              onChange={(assigneeId) => edit.change({ assigneeId })}
            />,
          )}
          {property(
            t("task.dueDate"),
            <DueDateField
              // Reads like dates elsewhere; the date field appears when used (S20-08).
              lazy={{
                today,
                done: status?.category === "done",
                emptyText: t("task.addDueDate"),
              }}
              label={t("task.dueDate")}
              value={edit.dueDate}
              overdue={status?.category !== "done" && edit.dueDate !== null && edit.dueDate < today}
              disabled={readOnly}
              onChange={(dueDate) => edit.change({ dueDate })}
            />,
          )}
          {property(
            t("repeat.label"),
            <RepeatField
              label={t("repeat.label")}
              value={edit.repeat}
              disabled={readOnly}
              onChange={(repeat) => edit.change({ repeat })}
            />,
          )}
          {property(
            t("task.labels"),
            <LabelsField
              label={t("task.labels")}
              value={edit.labelIds}
              disabled={readOnly}
              onChange={(labelIds) => edit.change({ labelIds })}
            />,
          )}
        </dl>

        <DescriptionField
          value={text.description}
          readOnly={readOnly}
          onChange={text.changeDescription}
          onBlur={text.flushDescription}
        />

        {task.parentId === null ? (
          <Subtasks project={project} task={task} view={view} state={state} readOnly={readOnly} />
        ) : null}

        <CommentsSection task={task} readOnly={readOnly} />

        <History task={task} today={today} />

        {readOnly ? null : (
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button variant="ghost" onClick={() => void duplicate(task, project)}>
              <CopyIcon aria-hidden className="size-4" />
              {t("task.duplicate")}
            </Button>
            <ConfirmDialog
              trigger={
                <Button variant="ghost" className="text-danger">
                  <TrashIcon aria-hidden className="size-4" />
                  {t("drawer.delete")}
                </Button>
              }
              title={t("drawer.deleteTitle", { key: task.key })}
              description={t("drawer.deleteBody")}
              confirmLabel={t("drawer.deleteConfirm")}
              onConfirm={async () => {
                try {
                  await deleteTask(task);
                  onClose();
                } catch {
                  // The notification has said why.
                }
              }}
            />
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title={t("drawer.discardTitle")}
        description={t("drawer.discardBody")}
        confirmLabel={t("drawer.discardConfirm")}
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
      />
    </Frame>
  );
}
