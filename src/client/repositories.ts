import type { CreateProjectInput, Project } from "@/shared/schemas/project";

/**
 * What the UI may ask of its data source. Screens and hooks depend only on these interfaces;
 * LocalRepository (browser storage, the demo) and HttpRepository (the API, from M2) implement
 * them and must pass the same conformance tests (docs/LLD-frontend.md section 3).
 */

export type Page<T> = { data: T[]; nextCursor: string | null };

export interface ProjectRepository {
  list(options?: { archived?: boolean }): Promise<Page<Project>>;
  /** Accepts the project id or its key; rejects with AppError("not_found"). */
  get(idOrKey: string): Promise<Project>;
  /** Rejects with AppError("validation_failed") or AppError("key_taken"). */
  create(input: CreateProjectInput): Promise<Project>;
}

export interface Repositories {
  projects: ProjectRepository;
}
