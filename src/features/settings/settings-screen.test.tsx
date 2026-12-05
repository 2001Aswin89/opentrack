// @vitest-environment jsdom
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DataExportProvider } from "@/client/data-export";
import { setupLocal } from "@/client/local/testing";
import { ThemeProvider } from "@/lib/theme/theme-provider";
import { renderWithApp } from "@/test/render-with-app";

import { SettingsScreen } from "./settings-screen";

/** The download in settings (docs/TEST-PLAN.md S29-09, S45-03). */

function polyfillMatchMedia() {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

afterEach(cleanup);

describe("S29-09 settings link to the export on the server", () => {
  it("links to the export when the app runs on the server", async () => {
    polyfillMatchMedia();
    renderWithApp(
      <ThemeProvider>
        <DataExportProvider value={{ kind: "link", url: "/api/v1/export" }}>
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
});

describe("S45-03 the demo offers its data as an export file", () => {
  it("builds the file when asked and hands it to the browser's download", async () => {
    polyfillMatchMedia();
    const file = new Blob(["{}"], { type: "application/json" });
    const create = vi.fn(() => file);
    const objectUrl = vi.fn(() => "blob:export");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: objectUrl, revokeObjectURL: revoke });
    const clicked: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({ href: this.getAttribute("href") ?? "", download: this.download });
    });
    renderWithApp(
      <ThemeProvider>
        <DataExportProvider
          value={{ kind: "file", create, fileName: () => "plotstead-export-2026-11-04.json" }}
        >
          <SettingsScreen />
        </DataExportProvider>
      </ThemeProvider>,
      { repositories: setupLocal(), route: { name: "settings" } },
    );
    expect(screen.getByText(/Load it into your own Plotstead/)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Download export" }));
    expect(create).toHaveBeenCalledOnce();
    expect(objectUrl).toHaveBeenCalledWith(file);
    expect(clicked).toEqual([
      { href: "blob:export", download: "plotstead-export-2026-11-04.json" },
    ]);
    vi.restoreAllMocks();
  });
});
