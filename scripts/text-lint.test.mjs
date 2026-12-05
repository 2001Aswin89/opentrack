import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/** The untranslated-text warnings (eslint.config.mjs; TEST-PLAN S14-01, S14-02). */

const eslint = new ESLint({ cwd: process.cwd() });
const TEXT_RULES = ["react/jsx-no-literals", "plotstead/attribute-text"];

async function warnings(code, filePath = "src/features/example/example.tsx") {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((message) => TEXT_RULES.includes(message.ruleId ?? ""));
}

describe("untranslated interface text", { timeout: 60_000 }, () => {
  it("S14-01 warns, without failing, about text written into a component", async () => {
    const found = await warnings(
      [
        'import { t } from "@/lib/i18n";',
        "export function Example() {",
        "  return (",
        "    <section>",
        "      <h2>Settings</h2>",
        '      <p>{"Saved"}</p>',
        '      <button aria-label="Close" title={"Close the panel"}>x</button>',
        '      <input placeholder="Search…" className="h-8" />',
        '      <img alt="Logo" src="/logo.png" />',
        '      <p>{t("app.name")}</p>',
        '      <span aria-label={t("app.name")} />',
        "    </section>",
        "  );",
        "}",
        "",
      ].join("\n"),
    );
    const texts = found.map((message) => message.message);
    expect(found.every((message) => message.severity === 1)).toBe(true);
    expect(texts.some((text) => text.includes("Settings"))).toBe(true);
    expect(texts.some((text) => text.includes("Saved"))).toBe(true);
    expect(texts.some((text) => text.includes('"x"'))).toBe(true);
    for (const attribute of ["Close", "Close the panel", "Search…", "Logo"]) {
      expect(
        texts.some((text) => text.includes(`"${attribute}"`)),
        attribute,
      ).toBe(true);
    }
    // className and t() calls are fine.
    expect(texts.some((text) => text.includes("h-8"))).toBe(false);
    expect(found).toHaveLength(7);
  });

  it("S14-02 separators are allowed, and test files are not checked", async () => {
    expect(await warnings("export const A = ({ a, b }) => <p>{a}/{b} · {a}</p>;\n")).toEqual([]);
    expect(
      await warnings("export const B = () => <p>Hello</p>;\n", "src/features/example/b.test.tsx"),
    ).toEqual([]);
  });

  it("S14-02 the app has no such warnings today", async () => {
    const results = await eslint.lintFiles(["src/**/*.tsx"]);
    const found = results.flatMap((result) =>
      result.messages
        .filter((message) => TEXT_RULES.includes(message.ruleId ?? ""))
        .map((message) => `${result.filePath}:${message.line} ${message.message}`),
    );
    expect(found).toEqual([]);
  });
});
