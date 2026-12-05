"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { TextAreaField, TextField } from "@/components/ui/text-field";
import { t } from "@/lib/i18n";
import { isProjectKey, normalizeProjectKey } from "@/shared/domain/project-key";
import { isAppError } from "@/shared/errors";
import { nextProjectColor, type PaletteColor } from "@/shared/palette";
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  type Project,
} from "@/shared/schemas/project";

import { useCreateProject, useProjects } from "./queries";

type FieldErrors = { name?: string; key?: string; form?: string };

/** "New project": name, key, colour and description (LLD-frontend 4.2). */
export function NewProjectDialog({
  trigger,
  onCreated,
  openRequest = 0,
}: {
  trigger: ReactNode;
  onCreated: (project: Project) => void;
  /** Changes each time something else (the command palette) asks for the dialog; 0 never. */
  openRequest?: number;
}) {
  const [open, setOpen] = useState(false);
  const [seenRequest, setSeenRequest] = useState(openRequest);
  if (openRequest !== seenRequest) {
    setSeenRequest(openRequest);
    if (openRequest) setOpen(true);
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={t("projects.newHeading")} className="max-w-lg">
        {/* Mounted only while open, so the form starts empty every time. */}
        <NewProjectForm
          onCancel={() => setOpen(false)}
          onCreated={(project) => {
            setOpen(false);
            onCreated(project);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function NewProjectForm({
  onCreated,
  onCancel,
}: {
  onCreated: (project: Project) => void;
  onCancel: () => void;
}) {
  const createProject = useCreateProject();
  const existing = useProjects().data?.data ?? [];
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [color, setColor] = useState<PaletteColor>(() =>
    nextProjectColor(existing.map((p) => p.color)),
  );
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  function clearError(field: keyof FieldErrors) {
    setErrors((previous) => ({ ...previous, [field]: undefined, form: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: FieldErrors = {};
    if (!name.trim()) found.name = t("projects.nameRequired");
    if (key && !isProjectKey(key)) found.key = t("projects.keyInvalid");
    setErrors(found);
    if (found.name || found.key) return;
    try {
      onCreated(
        await createProject.mutateAsync({ name, key: key || undefined, color, description }),
      );
    } catch (error) {
      if (isAppError(error, "key_taken")) setErrors({ key: t("errors.keyTaken") });
      else setErrors({ form: t(errorMessageKey(error)) });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4">
        <TextField
          label={t("projects.nameLabel")}
          name="projectName"
          autoComplete="off"
          placeholder={t("projects.namePlaceholder")}
          maxLength={PROJECT_NAME_MAX_LENGTH}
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
          autoCapitalize="characters"
          spellCheck={false}
          translate="no"
          value={key}
          onChange={(event) => {
            setKey(normalizeProjectKey(event.target.value));
            clearError("key");
          }}
          error={errors.key}
          helper={t("projects.keyHelp", { key: key || t("projects.keyExample") })}
        />
      </div>
      <ColorPicker label={t("projects.colorLabel")} value={color} onChange={setColor} />
      <TextAreaField
        label={t("projects.descriptionLabel")}
        name="projectDescription"
        maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      {errors.form ? (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" pending={createProject.isPending}>
          {t("projects.create")}
        </Button>
      </div>
    </form>
  );
}
