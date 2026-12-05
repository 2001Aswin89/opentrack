import { isAppError, type ErrorCode } from "@/shared/errors";

/**
 * Errors as `application/problem+json` (LLD-backend 6.2). Unexpected errors never leak SQL or
 * stack details: they become a generic `internal_error` carrying the request id for the logs.
 */

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 422,
  payload_too_large: 413,
  conflict: 409,
  version_conflict: 409,
  key_taken: 409,
  label_exists: 409,
  status_name_taken: 409,
  project_archived: 409,
  last_status: 409,
  too_many_tasks: 409,
  invalid_credentials: 401,
  invalid_setup_token: 403,
  setup_completed: 409,
  invite_invalid: 410,
  email_taken: 409,
  last_owner: 409,
  rate_limited: 429,
  internal_error: 500,
};

const TITLE: Record<ErrorCode, string> = {
  bad_request: "Bad request",
  unauthenticated: "Not signed in",
  forbidden: "Not allowed",
  not_found: "Not found",
  validation_failed: "Validation failed",
  payload_too_large: "Request too large",
  conflict: "Conflict",
  version_conflict: "Changed elsewhere",
  key_taken: "Key already used",
  label_exists: "Label already exists",
  status_name_taken: "Status name already used",
  project_archived: "Project is archived",
  last_status: "A project needs a status",
  too_many_tasks: "Too many tasks",
  invalid_credentials: "Wrong email or password",
  invalid_setup_token: "Wrong setup token",
  setup_completed: "Already set up",
  invite_invalid: "Invite link not valid",
  email_taken: "Email already in use",
  last_owner: "The owner stays",
  rate_limited: "Too many requests",
  internal_error: "Something went wrong",
};

/** The response for a thrown error, and whether it was unexpected (so the caller logs it). */
export function problemResponse(
  error: unknown,
  requestId: string,
): { response: Response; unexpected: boolean } {
  const known = isAppError(error) ? error : undefined;
  const code: ErrorCode = known?.code ?? "internal_error";
  const body = {
    type: `about:blank#${code}`,
    title: TITLE[code],
    status: STATUS[code],
    code,
    requestId,
    ...(known && known.fieldErrors.length > 0 ? { errors: known.fieldErrors } : {}),
    ...(known?.retryAfterSeconds === undefined ? {} : { retryAfter: known.retryAfterSeconds }),
  };
  const headers = new Headers({
    "content-type": "application/problem+json",
    "x-request-id": requestId,
    "cache-control": "no-store",
  });
  if (known?.retryAfterSeconds !== undefined) {
    headers.set("retry-after", String(known.retryAfterSeconds));
  }
  return {
    response: new Response(JSON.stringify(body), { status: STATUS[code], headers }),
    unexpected: known === undefined || code === "internal_error",
  };
}
