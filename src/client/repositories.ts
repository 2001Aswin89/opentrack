import type { Member } from "@/shared/schemas/member";
import type { Activity } from "@/shared/schemas/activity";
import type { Comment, CommentInput } from "@/shared/schemas/comment";
import type {
  CreateLabelInput,
  Label,
  LabelListItem,
  UpdateLabelInput,
} from "@/shared/schemas/label";
import type {
  CreateProjectInput,
  Project,
  ProjectListItem,
  UpdateProjectInput,
} from "@/shared/schemas/project";
import type {
  CreateStatusInput,
  DeleteStatusInput,
  ReorderStatusInput,
  Status,
  UpdateStatusInput,
} from "@/shared/schemas/status";
import type {
  Board,
  CreateTaskInput,
  MoveTaskInput,
  Task,
  TaskCountGroup,
  TaskCounts,
  TaskFilter,
  UpcomingQuery,
  UpdateTaskInput,
} from "@/shared/schemas/task";

/**
 * What the UI may ask of its data source. Screens and hooks depend only on these interfaces;
 * LocalRepository (browser storage, the demo) and HttpRepository (the API, from M2) implement
 * them and must pass the same conformance tests (docs/LLD-frontend.md section 3).
 */

export type Page<T> = { data: T[]; nextCursor: string | null };

export type ProjectWithStatuses = Project & { statuses: Status[] };

export interface ProjectRepository {
  /** Counts are for the project index only; the sidebar never asks for them (R31). */
  list(options?: { archived?: boolean; includeCounts?: boolean }): Promise<Page<ProjectListItem>>;
  /** Accepts the project id or its key; rejects with AppError("not_found"). */
  get(idOrKey: string): Promise<ProjectWithStatuses>;
  /** Creates the project and its default statuses. Rejects with "validation_failed" or "key_taken". */
  create(input: CreateProjectInput): Promise<Project>;
  /** Name, description and colour. Rejects with "version_conflict" or "project_archived". */
  update(id: string, input: UpdateProjectInput): Promise<Project>;
  /** Archived projects are hidden from the main list and read-only. */
  setArchived(id: string, archived: boolean): Promise<Project>;
  /** First page and count of every status column (LLD-backend 4.4, R31). */
  board(
    projectId: string,
    filter?: Omit<TaskFilter, "projectId">,
    perColumn?: number,
  ): Promise<Board>;
}

export interface StatusRepository {
  /** Appended to the project's statuses. Rejects with "status_name_taken". */
  create(projectId: string, input: CreateStatusInput): Promise<Status>;
  /** Returns the project's statuses in their new order. */
  reorder(id: string, input: ReorderStatusInput): Promise<Status[]>;
  /**
   * Rename or change category; tasks in it follow a category change. Rejects with
   * "status_name_taken" or "version_conflict".
   */
  update(id: string, input: UpdateStatusInput): Promise<Status>;
  /** Moves its tasks to `moveTasksTo`, then deletes it. Rejects with "last_status" or "too_many_tasks". */
  remove(id: string, input: DeleteStatusInput): Promise<void>;
}

export interface TaskRepository {
  list(filter: TaskFilter, options?: { cursor?: string; limit?: number }): Promise<Page<Task>>;
  /** Matching tasks per status or priority, for list group headers (one request). */
  counts(filter: TaskFilter, by: TaskCountGroup): Promise<TaskCounts>;
  /** What is due across every active project, overdue first (S50-01); rejects with "validation_failed". */
  upcoming(query: UpcomingQuery): Promise<Task[]>;
  get(id: string): Promise<Task>;
  /** "WEB-12"; rejects with AppError("not_found"). */
  getByKey(key: string): Promise<Task>;
  create(input: CreateTaskInput): Promise<Task>;
  /** Title and description edits need textVersion; may reject with "version_conflict". */
  update(id: string, input: UpdateTaskInput): Promise<Task>;
  move(id: string, input: MoveTaskInput): Promise<Task>;
  /** Soft delete of the task and its subtasks. */
  remove(id: string): Promise<void>;
  /** Undo of `remove`: the task and the subtasks deleted with it come back. */
  restore(id: string): Promise<Task>;
  setLabels(id: string, labelIds: string[]): Promise<Task>;
  activity(id: string): Promise<Activity[]>;
}

export interface LabelRepository {
  /** By name; `includeCounts` adds how many tasks use each (the labels manager). */
  list(options?: { includeCounts?: boolean }): Promise<LabelListItem[]>;
  /** Rejects with "label_exists" for a name already used (case-insensitive). */
  create(input: CreateLabelInput): Promise<Label>;
  /** Rename or recolour. Rejects with "label_exists" or "version_conflict". */
  update(id: string, input: UpdateLabelInput): Promise<Label>;
  /** Removes the label from every task; history keeps its name. */
  remove(id: string): Promise<void>;
}

export interface CommentRepository {
  /**
   * Oldest first, one page at a time; deleted comments stay as markers without their text.
   * Rejects with "not_found" for a task that does not exist or was deleted.
   */
  list(taskId: string, options?: { cursor?: string; limit?: number }): Promise<Page<Comment>>;
  /** Rejects with "validation_failed" (empty or too long) or "project_archived". */
  create(taskId: string, input: CommentInput): Promise<Comment>;
  /** The author's own comment only ("forbidden" otherwise); last write wins. */
  update(id: string, input: CommentInput): Promise<Comment>;
  /** The author's own comment only; it stays in the timeline as deleted. */
  remove(id: string): Promise<void>;
}

/** The people in the workspace (M2.5, TEST-PLAN S61-07): who tasks can be assigned to. */
export interface MemberRepository {
  /** The owner first, then admins, then members, each by name. */
  list(): Promise<Member[]>;
}

export interface Repositories {
  projects: ProjectRepository;
  statuses: StatusRepository;
  tasks: TaskRepository;
  labels: LabelRepository;
  comments: CommentRepository;
  members: MemberRepository;
}
