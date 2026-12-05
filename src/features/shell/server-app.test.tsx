// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThemeProvider } from "@/lib/theme/theme-provider";

import { ServerApp } from "./server-app";

/** The app on the server, before it has heard who is using it (docs/TEST-PLAN.md S25-04). */

function polyfillMatchMedia() {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("S25-04 the server does not say who is using the app", () => {
  it("says so with Try again, and shows the app once the server answers", async () => {
    const answers = [
      new Response("{}", { status: 503 }),
      new Response(
        JSON.stringify({ user: { id: "u1", name: "You" }, workspace: { name: "OpenTrack" } }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/me")) {
        return answers.shift() ?? new Response("{}", { status: 500 });
      }
      // The projects and the rest: nothing yet.
      return new Response(JSON.stringify({ data: [], nextCursor: null }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    polyfillMatchMedia();
    window.history.replaceState(null, "", "/app#/");

    render(
      <ThemeProvider>
        <ServerApp />
      </ThemeProvider>,
    );
    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 8000 });
    expect(screen.queryByRole("navigation")).toBeNull();

    await userEvent.setup().click(retry);
    await waitFor(() => expect(screen.getByText("OpenTrack")).toBeTruthy(), { timeout: 8000 });
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/me"))).toHaveLength(2);
  }, 20_000);
});
