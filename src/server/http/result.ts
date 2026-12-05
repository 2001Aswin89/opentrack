/**
 * What a route handler returns (LLD-backend 6): a JSON body, a file the browser saves, and any
 * cookies to set. Shared by the API's route tables.
 */
export type Result = {
  status?: number;
  body?: unknown;
  download?: { filename: string; chunks: AsyncGenerator<string> };
  /** `Set-Cookie` values, such as the session cookie after signing in. */
  cookies?: string[];
};

export const ok = (body: unknown, status = 200): Result => ({ status, body });
export const page = <T>(data: T[]) => ok({ data, nextCursor: null });
export const noContent: Result = { status: 204 };

/**
 * The JSON body as an object, or an empty one when there is none (or it is not an object). It is
 * typed as the input the service expects, but not trusted: every service checks its input with
 * its schema and answers `validation_failed` for anything wrong, missing fields included.
 */
export const object = <T>(body: unknown): T =>
  (body !== null && typeof body === "object" && !Array.isArray(body) ? body : {}) as T;
