"use client";

import { useState, type FormEvent } from "react";

import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { t } from "@/lib/i18n";
import { isProjectKey, normalizeProjectKey } from "@/shared/domain/project-key";
import { isAppError } from "@/shared/errors";
import type { Project } from "@/shared/schemas/project";

import { useCreateProject } from "./queries";

type FieldErrors = { name?: string; key?: string; form?: string };

export function CreateProjectForm({ onCreated }: { onCreated: (project: Project) => void }) {
  const createProject = useCreateProject();
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  function clearError(field: keyof FieldErrors) {
    setErrors((previous) => ({ ...previous, [field]: undefined, form: undefined }));
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (!name.trim()) next.name = t("projects.nameRequired");
    if (key && !isProjectKey(key)) next.key = t("projects.keyInvalid");
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (found.name || found.key) return;
    try {
      const project = await createProject.mutateAsync({ name, key: key || undefined });
      setName("");
      setKey("");
      onCreated(project);
    } catch (error) {
      if (isAppError(error, "key_taken")) setErrors({ key: t("errors.keyTaken") });
      else setErrors({ form: t(errorMessageKey(error)) });
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-labelledby="new-project-heading"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4"
    >
      <h2 id="new-project-heading" className="text-lg font-semibold text-fg">
        {t("projects.newHeading")}
      </h2>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField
          label={t("projects.nameLabel")}
          name="projectName"
          autoComplete="off"
          placeholder={t("projects.namePlaceholder")}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            clearError("name");
          }}
          error={errors.name}
        />
        <TextField
          label={t("projects.keyLabel")}
          name="projectKey"
          autoComplete="off"
          spellCheck={false}
          translate="no"
          value={key}
          onChange={(event) => {
            setKey(normalizeProjectKey(event.target.value));
            clearError("key");
          }}
          error={errors.key}
          helper={t("projects.keyHelp")}
        />
      </div>
      {errors.form ? (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      ) : null}
      <div>
        <Button type="submit" pending={createProject.isPending}>
          {t("projects.create")}
        </Button>
      </div>
    </form>
  );
}
