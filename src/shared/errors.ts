/**
 * Error codes shared by the API, the repositories and the UI (docs/LLD-backend.md 6.2).
 * The UI maps codes to translated messages; codes are never shown to users.
 */

export const ERROR_CODES = [
  "validation_failed",
  "bad_request",
  "payload_too_large",
  "not_found",
  "conflict",
  "key_taken",
  "label_exists",
  "status_name_taken",
  "last_status",
  "too_many_tasks",
  "project_archived",
  "version_conflict",
  "forbidden",
  "unauthenticated",
  "invalid_credentials",
  "invalid_setup_token",
  "setup_completed",
  "invite_invalid",
  "email_taken",
  "last_owner",
  "rate_limited",
  "internal_error",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type FieldError = { path: string; message: string };

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors: readonly FieldError[];
  /** For `rate_limited`: how many seconds until the caller may try again. */
  readonly retryAfterSeconds?: number;

  constructor(
    code: ErrorCode,
    message?: string,
    fieldErrors: readonly FieldError[] = [],
    retryAfterSeconds?: number,
  ) {
    super(message ?? code);
    this.name = "AppError";
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function isAppError(error: unknown, code?: ErrorCode): error is AppError {
  return error instanceof AppError && (code === undefined || error.code === code);
}
