import { suggestProjectKey } from "@/shared/domain/project-key";
import { AppError } from "@/shared/errors";
import type { IdGenerator } from "@/shared/ids";
import { nextProjectColor } from "@/shared/palette";
import {
  CreateProjectInputSchema,
  type CreateProjectInput,
  type Project,
} from "@/shared/schemas/project";
import { parseOrThrow } from "@/shared/validation";

import type { Page, ProjectRepository } from "../repositories";

import type { LocalStore } from "./local-store";

export type LocalRepositoryDeps = {
  store: LocalStore;
  clock: () => Date;
  newId: IdGenerator;
};

export function createLocalProjectRepository({
  store,
  clock,
  newId,
}: LocalRepositoryDeps): ProjectRepository {
  function find(idOrKey: string): Project | undefined {
    const wanted = idOrKey.toUpperCase();
    return store.read().projects.find((p) => p.id === idOrKey || p.key === wanted);
  }

  return {
    async list(options): Promise<Page<Project>> {
      const archived = options?.archived ?? false;
      const data = store
        .read()
        .projects.filter((p) => (p.archivedAt !== null) === archived)
        .sort((a, b) => a.name.localeCompare(b.name));
      return { data: structuredClone(data), nextCursor: null };
    },

    async get(idOrKey): Promise<Project> {
      const project = find(idOrKey);
      if (!project) throw new AppError("not_found", `No project ${idOrKey}`);
      return structuredClone(project);
    },

    async create(input: CreateProjectInput): Promise<Project> {
      const parsed = parseOrThrow(CreateProjectInputSchema, input);
      const existing = store.read().projects;
      const keys = existing.map((p) => p.key);

      const key = parsed.key ?? suggestProjectKey(parsed.name, keys);
      if (keys.includes(key)) {
        throw new AppError("key_taken", `Key ${key} is already used`, [
          { path: "key", message: "key_taken" },
        ]);
      }

      const now = clock().toISOString();
      const project: Project = {
        id: newId(),
        key,
        name: parsed.name,
        description: parsed.description,
        color: parsed.color ?? nextProjectColor(existing.map((p) => p.color)),
        archivedAt: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      store.update((data) => ({ ...data, projects: [...data.projects, project] }));
      return structuredClone(project);
    },
  };
}
