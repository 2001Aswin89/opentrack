import { describe, expect, it } from "vitest";

import { clearedSessionCookie, isHttps, readSessionToken, sessionCookie } from "./cookies";

const TOKEN = "a".repeat(43);
const request = (url: string, headers: Record<string, string> = {}) =>
  new Request(url, { headers });

describe("S58-02 the session cookie", () => {
  it("is HttpOnly, SameSite=Lax, for the whole site and kept 30 days", () => {
    const value = sessionCookie(TOKEN, false);
    expect(value).toBe(
      `plotstead_session=${TOKEN}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax`,
    );
    expect(value).not.toMatch(/Domain=/i);
  });

  it("is Secure on HTTPS", () => {
    expect(sessionCookie(TOKEN, true)).toMatch(/; Secure$/);
  });

  it("is cleared by expiring it", () => {
    expect(clearedSessionCookie(true)).toBe(
      "plotstead_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
    );
  });

  it("knows HTTPS from the address, or from a proxy only when the proxy is trusted", () => {
    expect(isHttps(request("https://pm.example.com/api/v1/me"), false)).toBe(true);
    expect(isHttps(request("http://localhost:3000/api/v1/me"), false)).toBe(false);
    const proxied = request("http://app:3000/api/v1/me", { "x-forwarded-proto": "https" });
    expect(isHttps(proxied, true)).toBe(true);
    expect(isHttps(proxied, false)).toBe(false);
  });

  it("is found among other cookies, and anything malformed is ignored", () => {
    const sent = (cookie: string) => request("http://localhost/", { cookie });
    expect(readSessionToken(sent(`theme=dark; plotstead_session=${TOKEN}; other=1`))).toBe(TOKEN);
    expect(readSessionToken(sent("theme=dark"))).toBeNull();
    expect(readSessionToken(sent("plotstead_session=short"))).toBeNull();
    expect(readSessionToken(sent(`plotstead_session=${TOKEN.slice(1)}!`))).toBeNull();
    expect(readSessionToken(request("http://localhost/"))).toBeNull();
  });
});
