import { describe, expect, it } from "vitest";

import { asTaskKey, matchItems } from "./palette-match";

const items = [
  { label: "All projects" },
  { label: "Settings" },
  { label: "Malabar Bakes website", hint: "MBW" },
  { label: "Project settings", keywords: "Malabar Bakes website MBW" },
  { label: "Use the dark theme" },
];

describe("S10-02 narrowing the palette", () => {
  const labels = (text: string) => matchItems(items, text).map((item) => item.label);

  it("keeps everything for an empty search", () => {
    expect(labels("  ")).toHaveLength(items.length);
  });

  it("needs every word, in the label, hint or keywords, ignoring case", () => {
    expect(labels("dark")).toEqual(["Use the dark theme"]);
    expect(labels("mbw")).toEqual(["Malabar Bakes website", "Project settings"]);
    expect(labels("malabar settings")).toEqual(["Project settings"]);
    expect(labels("nothing here")).toEqual([]);
  });

  it("puts labels that start with the text first, then labels with a word that does", () => {
    expect(labels("settings")).toEqual(["Settings", "Project settings"]);
    expect(labels("pro")).toEqual(["Project settings", "All projects"]);
  });
});

describe("S10-05 task keys", () => {
  it("recognises keys in any case and nothing else", () => {
    expect(asTaskKey(" mbw-3 ")).toBe("MBW-3");
    expect(asTaskKey("WEB2-120")).toBe("WEB2-120");
    expect(asTaskKey("MBW-0")).toBeNull();
    expect(asTaskKey("MBW 3")).toBeNull();
    expect(asTaskKey("3-MBW")).toBeNull();
  });
});
