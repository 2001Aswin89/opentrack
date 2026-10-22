"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CaretDownIcon, DotsSixVerticalIcon, DotsThreeIcon } from "@phosphor-icons/react";
import { useId, useRef, useState, type RefObject } from "react";

import { errorMessageKey } from "@/client/errors";
import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { IconButton } from "@/components/ui/tooltip";
import { useTaskCounts } from "@/features/tasks/queries";
import { StatusIcon } from "@/features/tasks/status-icon";
import { cn } from "@/lib/cn";
import {
  POINTER_DISTANCE_PX,
  REDUCED_MOTION_QUERY,
  TOUCH_DELAY_MS,
  TOUCH_TOLERANCE_PX,
} from "@/lib/drag";
import { t, tp, type MessageKey } from "@/lib/i18n";
import { useMediaQuery } from "@/lib/use-media-query";
import { isAppError } from "@/shared/errors";
import {
  MAX_STATUSES_PER_PROJECT,
  STATUS_CATEGORIES,
  STATUS_NAME_MAX_LENGTH,
  type Status,
  type StatusCategory,
} from "@/shared/schemas/status";

import { useCreateStatus, useDeleteStatus, useReorderStatus, useUpdateStatus } from "./queries";
import { moved, neighboursAt } from "./status-order";

const CATEGORY_NAMES: Record<StatusCategory, MessageKey> = {
  todo: "statuses.categoryTodo",
  active: "statuses.categoryActive",
  done: "statuses.categoryDone",
};

const errorText = (cause: unknown) => t(errorMessageKey(cause));

/**
 * The statuses editor (LLD-frontend 4.7; TEST-PLAN S19): the project's statuses in board order;
 * rename in place, change category, reorder by dragging or with Move up and Move down, add, and
 * delete after choosing where the tasks go. Archived projects show the list read-only.
 */
export function StatusesSection({ project }: { project: ProjectWithStatuses }) {
  const readOnly = project.archivedAt !== null;
  const reorder = useReorderStatus(project.key);
  const { toast } = useToast();
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const newName = useRef<HTMLInputElement>(null);
  // A move shows at once; the saved order replaces it once the project has reloaded.
  const [pendingOrder, setPendingOrder] = useState<string[] | null>(null);
  const order = pendingOrder ?? project.statuses.map((s) => s.id);
  const byId = new Map(project.statuses.map((s) => [s.id, s]));
  const shown = order.flatMap((id) => byId.get(id) ?? []);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: POINTER_DISTANCE_PX } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DELAY_MS, tolerance: TOUCH_TOLERANCE_PX },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function move(id: string, toIndex: number) {
    if (order.indexOf(id) === toIndex) return;
    setPendingOrder(moved(order, id, toIndex));
    reorder.mutate(
      { id, input: neighboursAt(order, id, toIndex) },
      {
        onError: (cause) => toast({ title: errorText(cause), tone: "danger" }),
        onSettled: () => setPendingOrder(null),
      },
    );
  }

  const nameOf = (id: UniqueIdentifier) => byId.get(String(id))?.name ?? "";
  const place = (active: UniqueIdentifier, over: UniqueIdentifier = active) => ({
    name: nameOf(active),
    position: order.indexOf(String(over)) + 1,
    total: order.length,
  });
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("statuses.pickedUp", place(active.id)),
    // Over its own place (as at the start of a drag) says nothing, so "Picked up" is heard.
    onDragOver: ({ active, over }) =>
      over && over.id !== active.id ? t("statuses.over", place(active.id, over.id)) : undefined,
    onDragEnd: ({ active, over }) =>
      over ? t("statuses.dropped", place(active.id, over.id)) : undefined,
    onDragCancel: ({ active }) => t("statuses.cancelled", { name: nameOf(active.id) }),
  };

  return (
    <section
      aria-labelledby="project-statuses"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="project-statuses" className="text-lg font-semibold text-fg">
        {t("statuses.heading")}
      </h2>
      <p className="max-w-(--width-reading) text-sm text-fg-secondary">{t("statuses.help")}</p>
      {readOnly ? (
        <ul aria-labelledby="project-statuses" className="flex flex-col">
          {shown.map((status) => (
            <li
              key={status.id}
              className="flex items-center gap-2 border-t border-border py-2 text-sm first:border-t-0"
            >
              <StatusIcon category={status.category} />
              <span className="min-w-0 flex-1 truncate text-fg">{status.name}</span>
              <span className="text-xs text-fg-muted">{t(CATEGORY_NAMES[status.category])}</span>
            </li>
          ))}
        </ul>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) => {
            if (over) move(String(active.id), order.indexOf(String(over.id)));
          }}
          accessibility={{
            announcements,
            screenReaderInstructions: { draggable: t("statuses.instructions") },
          }}
        >
          <SortableContext items={order} strategy={verticalListSortingStrategy}>
            <ul aria-labelledby="project-statuses" className="flex flex-col">
              {shown.map((status, index) => (
                <StatusRow
                  key={status.id}
                  status={status}
                  projectKey={project.key}
                  projectId={project.id}
                  index={index}
                  statuses={shown}
                  reducedMotion={reducedMotion}
                  onMove={(toIndex) => move(status.id, toIndex)}
                  afterDelete={() => newName.current}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      {readOnly ? null : <NewStatus project={project} count={shown.length} inputRef={newName} />}
    </section>
  );
}

function StatusRow({
  status,
  projectKey,
  projectId,
  index,
  statuses,
  reducedMotion,
  onMove,
  afterDelete,
}: {
  status: Status;
  projectKey: string;
  projectId: string;
  index: number;
  /** Every status of the project, in order. */
  statuses: Status[];
  reducedMotion: boolean;
  onMove: (toIndex: number) => void;
  /** Where focus goes once the row is gone. */
  afterDelete: () => HTMLElement | null;
}) {
  const update = useUpdateStatus(projectKey);
  const { toast } = useToast();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: status.id,
    attributes: { roleDescription: t("statuses.sortable") },
  });
  const [draft, setDraft] = useState(status.name);
  const [seen, setSeen] = useState(status.name);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const errorId = useId();
  const last = statuses.length - 1;

  // A new name saved here or elsewhere replaces the draft.
  if (status.name !== seen) {
    setSeen(status.name);
    setDraft(status.name);
  }

  function saveName() {
    const name = draft.trim();
    if (name === status.name) {
      setDraft(status.name);
      setError(null);
      return;
    }
    if (!name) {
      setError(t("statuses.nameRequired"));
      return;
    }
    update.mutate(
      { id: status.id, input: { name, version: status.version } },
      {
        onSuccess: () => setError(null),
        onError: (cause) => {
          if (isAppError(cause) && cause.code === "status_name_taken") {
            setError(t("errors.statusNameTaken"));
          } else {
            setDraft(status.name);
            toast({ title: errorText(cause), tone: "danger" });
          }
        },
      },
    );
  }

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition: reducedMotion ? undefined : transition,
      }}
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border bg-surface py-2 first:border-t-0",
        isDragging && "relative z-(--layer-drag) rounded-control shadow-2",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        aria-label={t("statuses.drag", { name: status.name })}
        {...attributes}
        {...listeners}
        className="inline-flex size-(--size-icon-button) shrink-0 cursor-grab touch-none items-center justify-center rounded-control text-fg-muted transition-feedback hover:bg-surface-muted hover:text-fg active:cursor-grabbing"
      >
        <DotsSixVerticalIcon aria-hidden className="size-4" />
      </button>
      <StatusIcon category={status.category} />
      <input
        aria-label={t("statuses.name", { name: status.name })}
        value={draft}
        maxLength={STATUS_NAME_MAX_LENGTH}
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
          } else if (event.key === "Escape" && draft !== status.name) {
            event.preventDefault();
            setDraft(status.name);
            setError(null);
          }
        }}
        className="h-(--size-control-compact) min-w-0 flex-1 basis-32 rounded-control border border-transparent bg-transparent px-1.5 text-sm text-fg transition-feedback hover:border-border focus-visible:border-border-strong aria-invalid:border-danger"
      />
      <CategoryMenu
        label={(category) =>
          t("statuses.category", { name: status.name, category: t(CATEGORY_NAMES[category]) })
        }
        value={status.category}
        onChange={(category) =>
          update.mutate(
            { id: status.id, input: { category, version: status.version } },
            { onError: (cause) => toast({ title: errorText(cause), tone: "danger" }) },
          )
        }
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            label={t("statuses.actions", { name: status.name })}
            icon={<DotsThreeIcon />}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(index - 1)}>
            {t("statuses.moveUp")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === last} onSelect={() => onMove(index + 1)}>
            {t("statuses.moveDown")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={statuses.length <= 1}
            onSelect={() => setDeleting(true)}
            className="text-danger"
          >
            {t("statuses.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? <FieldError id={errorId} message={error} /> : null}
      {deleting ? (
        <DeleteStatusDialog
          status={status}
          projectKey={projectKey}
          projectId={projectId}
          others={statuses.filter((s) => s.id !== status.id)}
          onClose={() => setDeleting(false)}
          afterDelete={afterDelete}
        />
      ) : null}
    </li>
  );
}

function CategoryMenu({
  label,
  value,
  onChange,
}: {
  /** The trigger's name for a category, e.g. "Category of Review: In progress". */
  label: (category: StatusCategory) => string;
  value: StatusCategory;
  onChange: (category: StatusCategory) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label(value)}
        className="inline-flex h-(--size-control-compact) items-center gap-1.5 rounded-control px-1.5 text-sm text-fg-secondary transition-feedback hover:bg-surface-muted hover:text-fg data-[state=open]:bg-surface-muted"
      >
        {t(CATEGORY_NAMES[value])}
        <CaretDownIcon aria-hidden className="size-3 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            const category = STATUS_CATEGORIES.find((option) => option === next);
            if (category && category !== value) onChange(category);
          }}
        >
          {STATUS_CATEGORIES.map((category) => (
            <DropdownMenuRadioItem key={category} value={category}>
              <StatusIcon category={category} />
              {t(CATEGORY_NAMES[category])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Deleting asks where the status's tasks go (LLD-backend 4.5) and says how many there are. It is
 * opened from the row's menu, so it decides where focus goes when it closes.
 */
function DeleteStatusDialog({
  status,
  projectKey,
  projectId,
  others,
  onClose,
  afterDelete,
}: {
  status: Status;
  projectKey: string;
  projectId: string;
  others: Status[];
  onClose: () => void;
  afterDelete: () => HTMLElement | null;
}) {
  const remove = useDeleteStatus(projectKey);
  const counts = useTaskCounts({ projectId }, "status", true);
  const { toast } = useToast();
  const [target, setTarget] = useState(others[0]?.id ?? "");
  const deleted = useRef(false);
  const name = useId();
  const count = counts.data?.[status.id] ?? 0;

  async function confirm() {
    try {
      await remove.mutateAsync({ id: status.id, input: { moveTasksTo: target } });
      deleted.current = true;
      toast({ title: t("statuses.deleted", { name: status.name }) });
      onClose();
    } catch (cause) {
      toast({ title: errorText(cause), tone: "danger" });
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        title={t("statuses.deleteTitle", { name: status.name })}
        description={
          counts.isPending
            ? t("statuses.deleteChoose")
            : count === 0
              ? t("statuses.deleteNoTasks")
              : tp("statuses.deleteCount", count)
        }
        onCloseAutoFocus={(event) => {
          const next = deleted.current ? afterDelete() : null;
          if (!next) return;
          event.preventDefault();
          next.focus();
        }}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">{t("common.cancel")}</Button>
            </DialogClose>
            <Button variant="danger" pending={remove.isPending} onClick={() => void confirm()}>
              {t("statuses.deleteConfirm")}
            </Button>
          </>
        }
      >
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1.5 text-sm font-medium text-fg">
            {t("statuses.moveTasksTo")}
          </legend>
          {others.map((other) => (
            <label
              key={other.id}
              className="flex min-h-(--size-control) cursor-pointer items-center gap-2 rounded-control px-2 text-sm text-fg transition-feedback hover:bg-surface-muted"
            >
              <input
                type="radio"
                name={name}
                value={other.id}
                checked={target === other.id}
                onChange={() => setTarget(other.id)}
                className="size-4 accent-(--accent)"
              />
              <StatusIcon category={other.category} />
              {other.name}
            </label>
          ))}
        </fieldset>
      </DialogContent>
    </Dialog>
  );
}

function NewStatus({
  project,
  count,
  inputRef,
}: {
  project: ProjectWithStatuses;
  count: number;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const create = useCreateStatus(project);
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<StatusCategory>("todo");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const full = count >= MAX_STATUSES_PER_PROJECT;

  function submit() {
    const wanted = name.trim();
    if (!wanted) {
      setError(t("statuses.nameRequired"));
      return;
    }
    create.mutate(
      { name: wanted, category },
      {
        onSuccess: () => {
          setName("");
          setCategory("todo");
          setError(null);
        },
        onError: (cause) => {
          if (isAppError(cause) && cause.code === "status_name_taken") {
            setError(t("errors.statusNameTaken"));
          } else {
            toast({ title: errorText(cause), tone: "danger" });
          }
        },
      },
    );
  }

  if (full) {
    return (
      <p className="border-t border-border pt-3 text-sm text-fg-muted">
        {t("statuses.limit", { max: MAX_STATUSES_PER_PROJECT })}
      </p>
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
      <Input
        ref={inputRef}
        name="status-name"
        aria-label={t("statuses.newName")}
        placeholder={t("statuses.newPlaceholder")}
        value={name}
        maxLength={STATUS_NAME_MAX_LENGTH}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setName(event.target.value);
          setError(null);
        }}
        className="h-(--size-control-compact) flex-1 basis-40 text-sm"
      />
      <CategoryMenu
        label={(shown) => t("statuses.newCategory", { category: t(CATEGORY_NAMES[shown]) })}
        value={category}
        onChange={setCategory}
      />
      <Button type="submit" variant="secondary" size="compact" pending={create.isPending}>
        {t("statuses.add")}
      </Button>
      {error ? <FieldError id={errorId} message={error} /> : null}
    </form>
  );
}
