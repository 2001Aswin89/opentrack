"use client";

import { useState, type FormEvent } from "react";

import { errorMessageKey } from "@/client/errors";
import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField, TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { useLeaveGuard } from "@/features/shell/leave-guard";
import { useNavigation } from "@/lib/nav/context";
import { t } from "@/lib/i18n";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useDraft } from "@/lib/use-draft";
import { isAppError } from "@/shared/errors";
import type { PaletteColor } from "@/shared/palette";
import { PROJECT_DESCRIPTION_MAX_LENGTH, PROJECT_NAME_MAX_LENGTH } from "@/shared/schemas/project";

import { ArchivedNotice, ProjectGate } from "./project-gate";
import { ProjectSettingsSkeleton } from "./project-skeletons";
import { StatusesSection } from "./statuses-section";
import { useSetProjectArchived, useUpdateProject } from "./queries";

/** Name, colour, description, statuses and archiving (LLD-frontend 4.7). */
export function ProjectSettingsScreen({ projectKey }: { projectKey: string }) {
  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <ProjectGate projectKey={projectKey} fallback={<ProjectSettingsSkeleton />}>
        {(project) => (
          <>
            <h1 className="text-xl font-semibold text-fg">{t("projectSettings.title")}</h1>
            <ArchivedNotice project={project} />
            <DetailsForm key={project.id} project={project} />
            <StatusesSection project={project} />
            {project.archivedAt === null ? <ArchiveSection project={project} /> : null}
          </>
        )}
      </ProjectGate>
    </div>
  );
}

type Details = { name: string; color: PaletteColor; description: string };

function DetailsForm({ project }: { project: ProjectWithStatuses }) {
  useDocumentTitle([t("projectSettings.title"), project.name]);
  const update = useUpdateProject();
  const { toast } = useToast();
  const draft = useDraft<Details>(
    { name: project.name, color: project.color, description: project.description },
    project.version,
  );
  const { name, color, description } = draft.values;
  useLeaveGuard(draft.dirty);
  const [errors, setErrors] = useState<{ name?: string; form?: string; conflict?: boolean }>({});
  // Save stays enabled (DESIGN.md 9); with nothing changed it says so instead of saving.
  const [nothingToSave, setNothingToSave] = useState(false);
  const readOnly = project.archivedAt !== null;

  function edit<K extends keyof Details>(field: K, value: Details[K]) {
    draft.set(field, value);
    setErrors({});
    setNothingToSave(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.dirty) {
      setNothingToSave(true);
      return;
    }
    if (!name.trim()) {
      setErrors({ name: t("projects.nameRequired") });
      return;
    }
    try {
      await update.mutateAsync({
        id: project.id,
        input: { name, color, description, version: draft.baseVersion },
      });
      draft.reset();
      toast({ title: t("projectSettings.saved") });
    } catch (error) {
      if (isAppError(error, "version_conflict")) {
        setErrors({ form: t("projectSettings.conflict"), conflict: true });
      } else {
        setErrors({ form: t(errorMessageKey(error)) });
      }
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-labelledby="project-details-heading"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="project-details-heading" className="text-lg font-semibold text-fg">
        {t("projectSettings.details")}
      </h2>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField
          label={t("projects.nameLabel")}
          name="projectName"
          autoComplete="off"
          maxLength={PROJECT_NAME_MAX_LENGTH}
          value={name}
          disabled={readOnly}
          onChange={(event) => edit("name", event.target.value)}
          error={errors.name}
        />
        <TextField
          label={t("projectSettings.keyLabel")}
          name="projectKey"
          value={project.key}
          readOnly
          translate="no"
          helper={t("projectSettings.keyHelp", { key: project.key })}
        />
      </div>
      <ColorPicker
        label={t("projects.colorLabel")}
        value={color}
        onChange={(value) => edit("color", value)}
        disabled={readOnly}
      />
      <TextAreaField
        label={t("projects.descriptionLabel")}
        name="projectDescription"
        maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
        value={description}
        disabled={readOnly}
        onChange={(event) => edit("description", event.target.value)}
      />
      {errors.form ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
          <p>{errors.form}</p>
          {errors.conflict ? (
            <Button
              variant="secondary"
              size="compact"
              onClick={() => {
                draft.reset();
                setErrors({});
              }}
            >
              {t("projectSettings.discard")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {readOnly ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" pending={update.isPending}>
            {t("projectSettings.save")}
          </Button>
          <p role="status" className="text-sm text-fg-muted">
            {draft.dirty
              ? t("projectSettings.unsaved")
              : nothingToSave
                ? t("projectSettings.nothingToSave")
                : null}
          </p>
        </div>
      )}
    </form>
  );
}

function ArchiveSection({ project }: { project: ProjectWithStatuses }) {
  const setArchived = useSetProjectArchived();
  const navigation = useNavigation();
  const { toast } = useToast();
  return (
    <section
      aria-labelledby="project-archive-heading"
      className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="project-archive-heading" className="text-lg font-semibold text-fg">
        {t("projectSettings.archiveHeading")}
      </h2>
      <p className="max-w-(--width-reading) text-sm text-fg-secondary">
        {t("projectSettings.archiveBody")}
      </p>
      <ConfirmDialog
        trigger={<Button variant="secondary">{t("projectSettings.archive")}</Button>}
        title={t("projectSettings.archiveConfirmTitle", { name: project.name })}
        description={t("projectSettings.archiveConfirmBody")}
        confirmLabel={t("projectSettings.archiveConfirm")}
        tone="default"
        onConfirm={async () => {
          try {
            await setArchived.mutateAsync({ id: project.id, archived: true });
            toast({ title: t("projectSettings.archived", { name: project.name }) });
            navigation.navigate({ name: "home" });
          } catch (error) {
            toast({ title: t(errorMessageKey(error)), tone: "danger" });
          }
        }}
      />
    </section>
  );
}
