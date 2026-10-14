import type { MessageKey } from "@/lib/i18n";
import { isAppError, type ErrorCode } from "@/shared/errors";

const MESSAGES: Partial<Record<ErrorCode, MessageKey>> = {
  validation_failed: "errors.validationFailed",
  key_taken: "errors.keyTaken",
  not_found: "errors.notFound",
};

/** The translation key to show for an error; never shows raw codes or messages to users. */
export function errorMessageKey(error: unknown): MessageKey {
  if (isAppError(error)) return MESSAGES[error.code] ?? "errors.generic";
  return "errors.generic";
}
