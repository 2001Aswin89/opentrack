"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { errorMessageKey } from "@/client/errors";
import { createTeamClient } from "@/client/http/team-client";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { AuthLayout } from "@/features/account/auth-screens";
import { t, type MessageKey } from "@/lib/i18n";
import { useDocumentTitle } from "@/lib/use-document-title";
import { isAppError } from "@/shared/errors";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PERSON_NAME_MAX_LENGTH,
} from "@/shared/schemas/auth";
import type { InvitationStatus } from "@/shared/schemas/member";

/** Where the API lives, and where the app opens once someone has joined. */
const API_BASE_URL = "/api/v1";
const APP_PATH = "/app";

const ROLE_NAMES: Record<InvitationStatus["role"], MessageKey> = {
  admin: "members.roleAdmin",
  member: "members.roleMember",
};

type Errors = { name?: string; email?: string; password?: string; form?: string };

/**
 * Joining with an invite link (TEST-PLAN S61-08, S61-09): the link's page says which workspace
 * and role it is for, then makes the person's account and signs them in. A link that no longer
 * works says to ask for a new one, whatever the reason.
 */
export function JoinScreen() {
  useDocumentTitle([t("join.title")]);
  const { token } = useParams<{ token: string }>();
  const [team] = useState(() => createTeamClient(API_BASE_URL));
  const [status, setStatus] = useState<InvitationStatus | "invalid" | "failed" | null>(null);

  useEffect(() => {
    let current = true;
    team.linkStatus(token).then(
      (found) => current && setStatus(found),
      (error: unknown) =>
        current && setStatus(isAppError(error, "invite_invalid") ? "invalid" : "failed"),
    );
    return () => {
      current = false;
    };
  }, [team, token]);

  if (status === null) {
    return (
      <AuthLayout heading={t("join.heading")} intro={t("join.checking")}>
        {null}
      </AuthLayout>
    );
  }
  if (status === "invalid" || status === "failed") {
    return (
      <AuthLayout
        heading={t("join.invalidHeading")}
        intro={t(status === "invalid" ? "join.invalidBody" : "errors.generic")}
      >
        <a href={APP_PATH} className="text-sm text-fg underline">
          {t("join.signInInstead")}
        </a>
      </AuthLayout>
    );
  }
  return <JoinForm token={token} status={status} join={team.join} />;
}

function JoinForm({
  token,
  status,
  join,
}: {
  token: string;
  status: InvitationStatus;
  join: ReturnType<typeof createTeamClient>["join"];
}) {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const field = (name: keyof typeof values) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [name]: event.target.value }));
      setErrors((current) => ({ ...current, [name]: undefined, form: undefined }));
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Errors = {};
    if (!values.name.trim()) found.name = t("account.fieldRequired");
    if (!values.email.includes("@")) found.email = t("account.emailInvalid");
    if (values.password.length < PASSWORD_MIN_LENGTH) {
      found.password = t("account.passwordTooShort", { min: PASSWORD_MIN_LENGTH });
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setPending(true);
    try {
      await join(token, values);
      // Signed in by the cookie the server just set; the app asks who this is when it opens.
      router.push(APP_PATH);
    } catch (error) {
      setPending(false);
      setErrors(
        isAppError(error, "email_taken")
          ? { email: t("errors.emailTaken") }
          : { form: t(errorMessageKey(error)) },
      );
    }
  }

  return (
    <AuthLayout
      heading={t("join.heading")}
      intro={t("join.intro", {
        workspace: status.workspaceName,
        role: t(ROLE_NAMES[status.role]).toLocaleLowerCase(),
      })}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label={t("setup.name")}
          autoComplete="name"
          maxLength={PERSON_NAME_MAX_LENGTH}
          {...field("name")}
        />
        <TextField
          label={t("account.email")}
          type="email"
          autoComplete="email"
          maxLength={EMAIL_MAX_LENGTH}
          {...field("email")}
        />
        <TextField
          label={t("account.password")}
          helper={t("account.passwordHelp", { min: PASSWORD_MIN_LENGTH })}
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          {...field("password")}
        />
        {errors.form ? (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        ) : null}
        <Button type="submit" pending={pending}>
          {t("join.submit", { workspace: status.workspaceName })}
        </Button>
      </form>
    </AuthLayout>
  );
}
