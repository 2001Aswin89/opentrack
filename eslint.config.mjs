import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const NO_PROCESS_ENV = {
  selector: "MemberExpression[object.name='process'][property.name='env']",
  message: "Read settings through src/server/config, never process.env directly (HLD 4.4).",
};

const NO_INNER_HTML = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message:
    "Only src/components/inline-script.tsx and the markdown renderer may set raw HTML (LLD-frontend 13).",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "lucide-react",
              message: "Use @phosphor-icons/react (docs/DESIGN.md section 7).",
            },
            {
              name: "zod",
              message:
                "Import z from @/shared/zod, which sets zod up for the demo's security policy.",
            },
          ],
        },
      ],
      "no-restricted-syntax": ["error", NO_PROCESS_ENV, NO_INNER_HTML],
    },
  },
  {
    // The single place that imports zod itself.
    files: ["src/shared/zod.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // The single place allowed to render raw HTML (pre-paint scripts).
    files: ["src/components/inline-script.tsx"],
    rules: { "no-restricted-syntax": ["error", NO_PROCESS_ENV] },
  },
  {
    // Configuration entry points are the only places allowed to read process.env.
    files: ["src/server/config/**", "*.config.*", "scripts/**"],
    rules: { "no-restricted-syntax": ["error", NO_INNER_HTML] },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "dist-demo/**",
    "dist-e2e/**",
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
