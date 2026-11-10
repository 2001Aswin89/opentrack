"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { errorMessageKey } from "@/client/errors";
import type { AuthClient } from "@/client/http/auth-client";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { t } from "@/lib/i18n";
import { useDocumentTitle } from "@/lib/use-document-title";
import { isAppError } from "@/shared/errors";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  WORKSPACE_NAME_MAX_LENGTH,
} from "@/shared/schemas/auth";

/**
 * The screens before the app (HLD 9; TEST-PLAN S58-09): first-run setup on a new instance, and
 * signing in. Both are plain forms the browser's password manager understands.
 */

type Errors = Partial<Record<string, string>>;

export function AuthLayout({
  heading,
  intro,
  children,
}: {
  heading: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-start justify-center bg-canvas px-4 py-12 sm:items-center">
      <div className="flex w-full max-w-(--width-auth) flex-col gap-6">
        <Logo className="h-7 w-auto self-start" />
        <div className="flex flex-col gap-6 rounded-card border border-border bg-surface p-5 shadow-1 sm:p-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold text-fg">{heading}</h1>
            <p className="text-sm text-fg-secondary">{intro}</p>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}

function FormError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}

/** Field errors from the server, by field, in words (the codes themselves are never shown). */
function fieldErrorsOf(error: unknown): Errors {
  if (!isAppError(error)) return {};
  const found: Errors = {};
  for (const field of error.fieldErrors) {
    found[field.path] =
      field.message === "invalid_setup_token"
        ? t("errors.invalidSetupToken")
        : field.path === "password" || field.path === "newPassword"
          ? t("account.passwordTooShort", { min: PASSWORD_MIN_LENGTH })
          : field.path === "email"
            ? t("account.emailInvalid")
            : t("account.fieldRequired");
  }
  return found;
}

export function SetupScreen({ auth, onDone }: { auth: AuthClient; onDone: () => void }) {
  useDocumentTitle([t("setup.title")]);
  const [values, setValues] = useState({
    setupToken: "",
    name: "",
    email: "",
    password: "",
    workspaceName: "",
  });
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
    for (const name of ["setupToken", "name", "workspaceName"] as const) {
      if (!values[name].trim()) found[name] = t("account.fieldRequired");
    }
    if (!values.email.includes("@")) found.email = t("account.emailInvalid");
    if (values.password.length < PASSWORD_MIN_LENGTH) {
      found.password = t("account.passwordTooShort", { min: PASSWORD_MIN_LENGTH });
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setPending(true);
    try {
      await auth.setup(values);
      onDone();
    } catch (error) {
      const byField = fieldErrorsOf(error);
      setErrors(Object.keys(byField).length > 0 ? byField : { form: t(errorMessageKey(error)) });
      setPending(false);
    }
  }

  return (
    <AuthLayout heading={t("setup.heading")} intro={t("setup.intro")}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label={t("setup.token")}
          helper={t("setup.tokenHelp")}
          autoComplete="off"
          spellCheck={false}
          translate="no"
          {...field("setupToken")}
        />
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
        <TextField
          label={t("setup.workspaceName")}
          helper={t("setup.workspaceNameHelp")}
          autoComplete="organization"
          maxLength={WORKSPACE_NAME_MAX_LENGTH}
          {...field("workspaceName")}
        />
        <FormError message={errors.form} />
        <Button type="submit" pending={pending}>
          {t("setup.submit")}
        </Button>
      </form>
    </AuthLayout>
  );
}

export function SignInScreen({ auth, onDone }: { auth: AuthClient; onDone: () => void }) {
  useDocumentTitle([t("signIn.title")]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError(t("signIn.missing"));
      return;
    }
    setPending(true);
    try {
      await auth.signIn({ email, password });
      onDone();
    } catch (caught) {
      setError(t(errorMessageKey(caught)));
      setPending(false);
    }
  }

  return (
    <AuthLayout heading={t("signIn.heading")} intro={t("signIn.intro")}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label={t("account.email")}
          name="email"
          type="email"
          autoComplete="username"
          maxLength={EMAIL_MAX_LENGTH}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(undefined);
          }}
        />
        <TextField
          label={t("account.password")}
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX_LENGTH}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setError(undefined);
          }}
        />
        <FormError message={error} />
        <Button type="submit" pending={pending}>
          {t("signIn.submit")}
        </Button>
      </form>
    </AuthLayout>
  );
}
