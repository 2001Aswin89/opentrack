"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";

import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";
import { cn } from "@/lib/cn";
import { t, tp } from "@/lib/i18n";
import { PROJECT_NAME_MAX_LENGTH, type Project } from "@/shared/schemas/project";
import { PROJECT_TEMPLATES, type ProjectTemplate } from "@/shared/templates";

import { useCreateProjectFromTemplate } from "./queries";

/** "Start from a template": pick one, name the project, create (LLD-frontend 4.2). */
export function TemplateDialog({
  trigger,
  onCreated,
}: {
  trigger: ReactNode;
  onCreated: (project: Project) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        title={t("templates.title")}
        description={t("templates.description")}
        className="max-w-lg"
      >
        <TemplateForm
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

function TemplateForm({
  onCreated,
  onCancel,
}: {
  onCreated: (project: Project) => void;
  onCancel: () => void;
}) {
  const create = useCreateProjectFromTemplate();
  const groupName = useId();
  const [template, setTemplate] = useState<ProjectTemplate | undefined>(PROJECT_TEMPLATES[0]);
  // The name follows the chosen template until the person types their own.
  const [customName, setCustomName] = useState<string | null>(null);
  const name = customName ?? (template ? t(template.name) : "");
  const [error, setError] = useState<{ name?: string; form?: string }>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!template) return;
    if (!name.trim()) {
      setError({ name: t("projects.nameRequired") });
      return;
    }
    try {
      onCreated(await create.mutateAsync({ template, input: { name } }));
    } catch (failure) {
      setError({ form: t(errorMessageKey(failure)) });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-fg">{t("templates.choose")}</legend>
        {PROJECT_TEMPLATES.map((option) => (
          <label
            key={option.id}
            className={cn(
              "flex cursor-pointer gap-3 rounded-card border border-border bg-surface p-3 transition-feedback hover:bg-surface-muted",
              "has-[:checked]:border-accent has-[:checked]:bg-accent-subtle",
              "has-[:focus-visible]:outline-(length:--focus-width) has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-solid",
            )}
          >
            <input
              type="radio"
              name={groupName}
              value={option.id}
              checked={template?.id === option.id}
              onChange={() => setTemplate(option)}
              className="mt-1 accent-(--accent)"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium text-fg">{t(option.name)}</span>
              <span className="text-sm text-fg-secondary">{t(option.description)}</span>
              <span className="text-xs text-fg-muted">
                {tp("templates.taskCount", option.tasks.length)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <TextField
        label={t("projects.nameLabel")}
        name="projectName"
        autoComplete="off"
        maxLength={PROJECT_NAME_MAX_LENGTH}
        value={name}
        onChange={(event) => {
          setCustomName(event.target.value);
          setError({});
        }}
        error={error.name}
      />
      {error.form ? (
        <p role="alert" className="text-sm text-danger">
          {error.form}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" pending={create.isPending}>
          {t("projects.create")}
        </Button>
      </div>
    </form>
  );
}
