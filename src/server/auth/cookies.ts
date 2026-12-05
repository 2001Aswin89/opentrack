/**
 * The session cookie (HLD 9; TEST-PLAN S58-02): HttpOnly so scripts cannot read it, SameSite=Lax
 * so other sites cannot send it with a change, host-only (no Domain), and Secure on HTTPS. No
 * other module reads or writes cookies.
 */

export const SESSION_COOKIE = "plotstead_session";
export const SESSION_DAYS = 30;
const SESSION_SECONDS = SESSION_DAYS * 86_400;
/** base64url of 32 random bytes; anything else is not one of ours. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Whether the browser reached us over HTTPS, as itself or through a proxy we trust. */
export function isHttps(request: Request, trustProxy: boolean): boolean {
  if (trustProxy) {
    const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    if (forwarded) return forwarded === "https";
  }
  return new URL(request.url).protocol === "https:";
}

function cookie(value: string, maxAge: number, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${value}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export const sessionCookie = (token: string, secure: boolean) =>
  cookie(token, SESSION_SECONDS, secure);

export const clearedSessionCookie = (secure: boolean) => cookie("", 0, secure);

/** The session token the browser sent, if it sent a well-formed one. */
export function readSessionToken(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at === -1 || part.slice(0, at).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(at + 1).trim();
    return TOKEN.test(value) ? value : null;
  }
  return null;
}
