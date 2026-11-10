import type { MessageKey } from "@/lib/i18n";
import { isAppError, type ErrorCode } from "@/shared/errors";

const MESSAGES: Partial<Record<ErrorCode, MessageKey>> = {
  validation_failed: "errors.validationFailed",
  key_taken: "errors.keyTaken",
  label_exists: "errors.labelExists",
  status_name_taken: "errors.statusNameTaken",
  last_status: "errors.lastStatus",
  too_many_tasks: "errors.tooManyTasks",
  project_archived: "errors.projectArchived",
  version_conflict: "errors.versionConflict",
  not_found: "errors.notFound",
  invalid_credentials: "errors.invalidCredentials",
  invalid_setup_token: "errors.invalidSetupToken",
  setup_completed: "errors.setupCompleted",
  rate_limited: "errors.rateLimited",
  invite_invalid: "errors.inviteInvalid",
  email_taken: "errors.emailTaken",
  last_owner: "errors.lastOwner",
  forbidden: "errors.forbidden",
};

/** The translation key to show for an error; never shows raw codes or messages to users. */
export function errorMessageKey(error: unknown): MessageKey {
  if (isAppError(error)) return MESSAGES[error.code] ?? "errors.generic";
  return "errors.generic";
}
