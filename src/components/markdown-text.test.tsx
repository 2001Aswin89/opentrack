// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MarkdownText } from "./markdown-text";

const show = (text: string) => render(<MarkdownText text={text} />).container;

describe("Markdown descriptions", () => {
  afterEach(cleanup);

  it("S13-01 formats headings, emphasis, lists, task lists, quotes, code and tables", () => {
    const container = show(
      [
        "# Plan",
        "Some **bold** and _soft_ words, and `code`.",
        "- one",
        "- two",
        "",
        "1. first",
        "",
        "- [x] Photos",
        "- [ ] Menu",
        "",
        "> A quote",
        "",
        "```",
        "npm run dev",
        "```",
        "",
        "| Day | Task |",
        "| --- | --- |",
        "| Mon | Call |",
      ].join("\n"),
    );
    // Headings start at h3, below the drawer's own h2 and h3.
    expect(screen.getByRole("heading", { level: 3, name: "Plan" })).toBeTruthy();
    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelector("em")?.textContent).toBe("soft");
    expect(container.querySelectorAll("ul > li").length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector("ol > li")?.textContent).toBe("first");
    expect(screen.getByText("Done:")).toBeTruthy();
    expect(screen.getByText("Not done:")).toBeTruthy();
    expect(container.querySelector("input")).toBeNull();
    expect(container.querySelector("blockquote")?.textContent?.trim()).toBe("A quote");
    expect(container.querySelector("pre code")?.textContent).toContain("npm run dev");
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Call" })).toBeTruthy();
  });

  it("S13-02 shows HTML as text and never runs it", () => {
    const container = show(
      'Hello <script>alert("x")</script> and <b>bold</b>\n\n<img src=x onerror=alert(1)>',
    );
    expect(container.querySelector("script, b, img")).toBeNull();
    expect(container.textContent).toContain('<script>alert("x")</script>');
    expect(container.textContent).toContain("<b>bold</b>");
    expect(container.textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("S13-02 links open in a new tab without access to this page; unsafe links are dropped", () => {
    show(
      "[Site](https://example.com) [Bad](javascript:alert(1)) ![Logo](https://example.com/logo.png)",
    );
    const site = screen.getByRole("link", { name: "Site" });
    expect(site.getAttribute("href")).toBe("https://example.com");
    expect(site.getAttribute("target")).toBe("_blank");
    expect(site.getAttribute("rel")).toBe("noopener noreferrer nofollow");
    const bad = screen.getByText("Bad").closest("a");
    expect(bad?.getAttribute("href") ?? "").not.toMatch(/javascript/i);
    // Images are links, so nothing is loaded from elsewhere.
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByRole("link", { name: "Logo" }).getAttribute("href")).toBe(
      "https://example.com/logo.png",
    );
  });
});
