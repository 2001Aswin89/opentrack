"use client";

import { useState, type FormEvent } from "react";

import { errorMessageKey } from "@/client/errors";
import type { ProjectWithStatuses } from "@/client/repositories";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField, TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { useNavigation } from "@/lib/nav/context";
import { t } from "@/lib/i18n";
import type { PaletteColor } from "@/shared/palette";

import { ArchivedNotice, ProjectGate } from "./project-gate";
import { ProjectSettingsSkeleton } from "./project-skeletons";
import { useSetProjectArchived, useUpdateProject } from "./queries";

/** Name, colour, description and archiving (LLD-frontend 4.7). Statuses are edited in M2.5. */
export function ProjectSettingsScreen({ projectKey }: { projectKey: string }) {
  return (
    <div className="mx-auto flex w-full max-w-(--width-page) flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <ProjectGate projectKey={projectKey} fallback={<ProjectSettingsSkeleton />}>
        {(project) => (
          <>
            <h1 className="text-xl font-semibold text-fg">{t("projectSettings.title")}</h1>
            <ArchivedNotice project={project} />
            {/* Keyed by version, so the form starts from the saved values after each change. */}
            <DetailsForm key={project.version} project={project} />
            {project.archivedAt === null ? <ArchiveSection project={project} /> : null}
          </>
        )}
      </ProjectGate>
    </div>
  );
}

function DetailsForm({ project }: { project: ProjectWithStatuses }) {
  const update = useUpdateProject();
  const { toast } = useToast();
  const [name, setName] = useState(project.name);
  const [color, setColor] = useState<PaletteColor>(project.color);
  const [description, setDescription] = useState(project.description);
  const [errors, setErrors] = useState<{ name?: string; form?: string }>({});
  const readOnly = project.archivedAt !== null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setErrors({ name: t("projects.nameRequired") });
      return;
    }
    try {
      await update.mutateAsync({
        id: project.id,
        input: { name, color, description, version: project.version },
      });
      toast({ title: t("projectSettings.saved") });
    } catch (error) {
      setErrors({ form: t(errorMessageKey(error)) });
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
          value={name}
          disabled={readOnly}
          onChange={(event) => {
            setName(event.target.value);
            setErrors({});
          }}
          error={errors.name}
        />
        <TextField
          label={t("projectSettings.keyLabel")}
          name="projectKey"
          value={project.key}
          readOnly
          translate="no"
          helper={t("projectSettings.keyHelp")}
        />
      </div>
      <ColorPicker
        label={t("projects.colorLabel")}
        value={color}
        onChange={setColor}
        disabled={readOnly}
      />
      <TextAreaField
        label={t("projects.descriptionLabel")}
        name="projectDescription"
        value={description}
        disabled={readOnly}
        onChange={(event) => setDescription(event.target.value)}
      />
      {errors.form ? (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      ) : null}
      {readOnly ? null : (
        <div>
          <Button type="submit" pending={update.isPending}>
            {t("projectSettings.save")}
          </Button>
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
