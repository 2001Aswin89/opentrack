"use client";

import dynamic from "next/dynamic";
import { useId, useState, type KeyboardEvent } from "react";

import { useCan, useMe } from "@/client/session";
import { useMemberNames } from "@/features/members/queries";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LoadError } from "@/components/ui/load-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import { COMMENT_MAX_LENGTH, isEdited, type Comment } from "@/shared/schemas/comment";
import type { Task } from "@/shared/schemas/task";

import { useCommentActions, useComments } from "./use-comments";

/** The renderer loads with the first comment shown, not with the page. */
const MarkdownText = dynamic(() => import("@/components/markdown-text"), {
  loading: () => <Skeleton className="h-4 w-3/4" />,
});

const TEXTAREA =
  "min-h-16 w-full min-w-0 resize-y rounded-control border border-border-strong bg-surface px-2.5 py-1.5 text-fg placeholder:text-fg-muted";

/** Ctrl+Enter or Cmd+Enter sends, as in most comment boxes. */
const isSend = (event: KeyboardEvent) => event.key === "Enter" && (event.ctrlKey || event.metaKey);

/**
 * A task's comments (LLD-frontend 4.5, LLD-backend 4.10): oldest first, with the composer at the
 * bottom. People edit and delete their own; a deleted one stays as "Comment deleted". Archived
 * projects show them without the composer or the actions.
 */
export function CommentsSection({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const comments = useComments(task.id);
  const [now] = useState(() => new Date());
  const headingId = useId();
  const all = comments.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="text-sm font-medium text-fg">
        {t("comments.heading")}
      </h3>
      {comments.isPending ? (
        <div role="status" aria-label={t("comments.loading")} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : comments.isError ? (
        <LoadError error={comments.error} onRetry={() => comments.refetch()} />
      ) : (
        <>
          {all.length === 0 ? (
            <p className="text-sm text-fg-muted">{t("comments.empty")}</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {all.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  now={now}
                  readOnly={readOnly}
                  taskId={task.id}
                />
              ))}
            </ol>
          )}
          {comments.hasNextPage ? (
            <Button
              variant="ghost"
              size="compact"
              className="self-start"
              disabled={comments.isFetchingNextPage}
              onClick={() => comments.fetchNextPage()}
            >
              {t("comments.more")}
            </Button>
          ) : null}
        </>
      )}
      {readOnly ? null : <Composer taskId={task.id} />}
    </section>
  );
}

function CommentItem({
  comment,
  now,
  readOnly,
  taskId,
}: {
  comment: Comment;
  now: Date;
  readOnly: boolean;
  taskId: string;
}) {
  const me = useMe();
  const nameOf = useMemberNames();
  // Owners and admins may delete anyone's comment (S61-06); editing stays the author's.
  const moderates = useCan("comment.moderate");
  const { update, remove } = useCommentActions(taskId);
  const { toast } = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const mine = comment.authorId === me.id;
  // Someone who has left keeps their comments; their name goes with them (S61-05).
  const author = mine ? t("comments.you") : (nameOf(comment.authorId) ?? t("comments.someone"));

  if (comment.deletedAt !== null) {
    return <li className="text-sm text-fg-muted italic">{t("comments.deleted")}</li>;
  }

  async function save() {
    if (editing === null || editing.trim() === "") return;
    try {
      await update.mutateAsync({ id: comment.id, body: editing });
      setEditing(null);
    } catch {
      toast({ title: t("comments.saveFailed"), tone: "danger" });
    }
  }

  return (
    <li className="flex flex-col gap-1">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-medium text-fg">{author}</span>
        <time
          dateTime={comment.createdAt}
          title={formatDateTime(comment.createdAt)}
          className="text-xs text-fg-muted"
        >
          {formatRelativeTime(comment.createdAt, now)}
        </time>
        {isEdited(comment) ? (
          <span className="text-xs text-fg-muted" title={formatDateTime(comment.updatedAt)}>
            {t("comments.edited")}
          </span>
        ) : null}
      </p>
      {editing === null ? (
        <div className="text-sm text-fg">
          <MarkdownText text={comment.body} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <textarea
            aria-label={t("comments.editLabel")}
            value={editing}
            maxLength={COMMENT_MAX_LENGTH}
            // The person just chose Edit, so the box takes the keyboard.
            autoFocus
            onChange={(event) => setEditing(event.target.value)}
            onKeyDown={(event) => {
              if (isSend(event)) {
                event.preventDefault();
                void save();
              }
              if (event.key === "Escape") {
                event.stopPropagation();
                setEditing(null);
              }
            }}
            className={TEXTAREA}
          />
          <div className="flex gap-2">
            <Button
              size="compact"
              disabled={update.isPending || editing.trim() === ""}
              onClick={() => void save()}
            >
              {t("comments.save")}
            </Button>
            <Button variant="ghost" size="compact" onClick={() => setEditing(null)}>
              {t("comments.cancel")}
            </Button>
          </div>
        </div>
      )}
      {(mine || moderates) && !readOnly && editing === null ? (
        <div className="flex gap-1">
          {mine ? (
            <Button variant="ghost" size="compact" onClick={() => setEditing(comment.body)}>
              {t("comments.edit")}
            </Button>
          ) : null}
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="compact">
                {t("comments.delete")}
              </Button>
            }
            title={t("comments.deleteTitle")}
            description={t("comments.deleteBody")}
            confirmLabel={t("comments.deleteConfirm")}
            tone="danger"
            onConfirm={async () => {
              try {
                await remove.mutateAsync(comment.id);
              } catch {
                toast({ title: t("comments.deleteFailed"), tone: "danger" });
              }
            }}
          />
        </div>
      ) : null}
    </li>
  );
}

function Composer({ taskId }: { taskId: string }) {
  const { create } = useCommentActions(taskId);
  const { toast } = useToast();
  const [body, setBody] = useState("");
  const id = useId();
  const empty = body.trim() === "";

  async function send() {
    if (empty || create.isPending) return;
    try {
      await create.mutateAsync({ body });
      setBody("");
    } catch {
      // The text stays in the box, so nothing typed is lost.
      toast({ title: t("comments.saveFailed"), tone: "danger" });
    }
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label htmlFor={id} className="text-sm text-fg-secondary">
        {t("comments.add")}
      </label>
      <textarea
        id={id}
        name="comment"
        rows={2}
        value={body}
        maxLength={COMMENT_MAX_LENGTH}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (isSend(event)) {
            event.preventDefault();
            void send();
          }
        }}
        className={TEXTAREA}
      />
      <div className="flex items-center justify-between gap-2">
        <p id={`${id}-hint`} className="text-xs text-fg-muted">
          {t("comments.addHint")}
        </p>
        <Button type="submit" size="compact" disabled={empty || create.isPending}>
          {create.isPending ? t("comments.sending") : t("comments.send")}
        </Button>
      </div>
    </form>
  );
}
