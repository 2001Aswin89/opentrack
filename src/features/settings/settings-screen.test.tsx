// @vitest-environment jsdom
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DataExportProvider } from "@/client/data-export";
import { setupLocal } from "@/client/local/testing";
import { ThemeProvider } from "@/lib/theme/theme-provider";
import { renderWithApp } from "@/test/render-with-app";

import { SettingsScreen } from "./settings-screen";

/** The download in settings (docs/TEST-PLAN.md S29-09). */

function polyfillMatchMedia() {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

afterEach(cleanup);

describe("S29-09 settings offer the export on the server only", () => {
  it("links to the export when the app runs on the server", async () => {
    polyfillMatchMedia();
    renderWithApp(
      <ThemeProvider>
        <DataExportProvider value={{ url: "/api/v1/export" }}>
          <SettingsScreen />
        </DataExportProvider>
      </ThemeProvider>,
      { repositories: setupLocal(), route: { name: "settings" } },
    );
    expect(screen.getByRole("heading", { name: "Your data" })).toBeTruthy();
    const link = screen.getByRole("link", { name: "Download export" });
    expect(link.getAttribute("href")).toBe("/api/v1/export");
    expect(link.hasAttribute("download")).toBe(true);
  });

  it("shows nothing about it in the demo, whose data stays in the browser", () => {
    polyfillMatchMedia();
    renderWithApp(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
      { repositories: setupLocal(), route: { name: "settings" } },
    );
    expect(screen.queryByRole("link", { name: "Download export" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your data" })).toBeNull();
  });
});
