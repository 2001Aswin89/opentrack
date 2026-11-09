"use client";

import { useState, type FormEvent } from "react";

import { useAccount, type Account } from "@/client/account";
import { errorMessageKey } from "@/client/errors";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import { isAppError } from "@/shared/errors";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/shared/schemas/auth";

/**
 * Your account, in Settings on the server (TEST-PLAN S58-10): who is signed in, and a new
 * password, given the current one. The demo has no accounts, so it shows nothing.
 */
export function AccountSection() {
  const account = useAccount();
  if (!account) return null;
  return (
    <section
      aria-labelledby="settings-account"
      className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id="settings-account" className="text-lg font-semibold text-fg">
        {t("account.heading")}
      </h2>
      {account.email ? (
        <p className="text-sm text-fg-secondary">
          {t("account.signedInAs", { email: account.email })}
        </p>
      ) : null}
      <ChangePasswordForm account={account} />
    </section>
  );
}

type Errors = { current?: string; next?: string; confirm?: string; form?: string };

function ChangePasswordForm({ account }: { account: Account }) {
  const { toast } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Errors = {};
    if (!current) found.current = t("account.fieldRequired");
    if (next.length < PASSWORD_MIN_LENGTH) {
      found.next = t("account.passwordTooShort", { min: PASSWORD_MIN_LENGTH });
    } else if (confirm !== next) {
      found.confirm = t("account.passwordsDiffer");
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setPending(true);
    try {
      await account.changePassword({ currentPassword: current, newPassword: next });
      setCurrent("");
      setNext("");
      setConfirm("");
      toast({ title: t("account.passwordChanged") });
    } catch (error) {
      const wrongCurrent =
        isAppError(error) && error.fieldErrors.some((field) => field.path === "currentPassword");
      setErrors(
        wrongCurrent
          ? { current: t("account.currentPasswordWrong") }
          : { form: t(errorMessageKey(error)) },
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex w-full max-w-(--width-auth) flex-col gap-4">
      <h3 className="text-sm font-semibold text-fg">{t("account.changePassword")}</h3>
      {/* For password managers: which account this password belongs to. */}
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={account.email ?? ""}
        readOnly
        hidden
      />
      <TextField
        label={t("account.currentPassword")}
        type="password"
        autoComplete="current-password"
        maxLength={PASSWORD_MAX_LENGTH}
        value={current}
        error={errors.current}
        onChange={(event) => {
          setCurrent(event.target.value);
          setErrors((previous) => ({ ...previous, current: undefined, form: undefined }));
        }}
      />
      <TextField
        label={t("account.newPassword")}
        helper={t("account.passwordHelpSignOut", { min: PASSWORD_MIN_LENGTH })}
        type="password"
        autoComplete="new-password"
        maxLength={PASSWORD_MAX_LENGTH}
        value={next}
        error={errors.next}
        onChange={(event) => {
          setNext(event.target.value);
          setErrors((previous) => ({ ...previous, next: undefined, form: undefined }));
        }}
      />
      <TextField
        label={t("account.confirmPassword")}
        type="password"
        autoComplete="new-password"
        maxLength={PASSWORD_MAX_LENGTH}
        value={confirm}
        error={errors.confirm}
        onChange={(event) => {
          setConfirm(event.target.value);
          setErrors((previous) => ({ ...previous, confirm: undefined, form: undefined }));
        }}
      />
      {errors.form ? (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      ) : null}
      <Button type="submit" variant="secondary" pending={pending} className="self-start">
        {t("account.changePasswordSubmit")}
      </Button>
    </form>
  );
}
