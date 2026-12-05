import type { Activity } from "@/shared/schemas/activity";
import type { CreateLabelInput, Label } from "@/shared/schemas/label";
import type { CreateProjectInput, Project } from "@/shared/schemas/project";
import type { Status } from "@/shared/schemas/status";
import type {
  Board,
  CreateTaskInput,
  MoveTaskInput,
  Task,
  TaskFilter,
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
  list(options?: { archived?: boolean }): Promise<Page<Project>>;
  /** Accepts the project id or its key; rejects with AppError("not_found"). */
  get(idOrKey: string): Promise<ProjectWithStatuses>;
  /** Creates the project and its default statuses. Rejects with "validation_failed" or "key_taken". */
  create(input: CreateProjectInput): Promise<Project>;
  /** First page and count of every status column (LLD-backend 4.4, R31). */
  board(
    projectId: string,
    filter?: Omit<TaskFilter, "projectId">,
    perColumn?: number,
  ): Promise<Board>;
}

export interface TaskRepository {
  list(filter: TaskFilter, options?: { cursor?: string; limit?: number }): Promise<Page<Task>>;
  get(id: string): Promise<Task>;
  /** "WEB-12"; rejects with AppError("not_found"). */
  getByKey(key: string): Promise<Task>;
  create(input: CreateTaskInput): Promise<Task>;
  /** Title and description edits need textVersion; may reject with "version_conflict". */
  update(id: string, input: UpdateTaskInput): Promise<Task>;
  move(id: string, input: MoveTaskInput): Promise<Task>;
  /** Soft delete of the task and its subtasks. */
  remove(id: string): Promise<void>;
  setLabels(id: string, labelIds: string[]): Promise<Task>;
  activity(id: string): Promise<Activity[]>;
}

export interface LabelRepository {
  list(): Promise<Label[]>;
  /** Rejects with "label_exists" for a name already used (case-insensitive). */
  create(input: CreateLabelInput): Promise<Label>;
}

export interface Repositories {
  projects: ProjectRepository;
  tasks: TaskRepository;
  labels: LabelRepository;
}
