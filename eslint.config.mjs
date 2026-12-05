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

/**
 * Interface text comes from the catalog through t() (HLD 4.4, LLD-frontend 11). These warn, never
 * fail, when text is written straight into a component. Characters that are not words (separators)
 * may stay as they are.
 */
const ALLOWED_TEXT = ["/", "·", ",", "(", ")", ":", "-", "+"];
const TEXT_ATTRIBUTES = new Set(["aria-label", "placeholder", "title", "alt", "label"]);

const textPlugin = {
  rules: {
    "attribute-text": {
      meta: {
        type: "suggestion",
        messages: {
          text: 'Text the user sees comes from t() (src/messages/en.json), not "{{text}}".',
        },
      },
      create(context) {
        const literal = (value) => {
          if (value?.type === "Literal") return value.value;
          if (value?.type === "JSXExpressionContainer" && value.expression.type === "Literal") {
            return value.expression.value;
          }
          return undefined;
        };
        return {
          JSXAttribute(node) {
            if (node.name.type !== "JSXIdentifier" || !TEXT_ATTRIBUTES.has(node.name.name)) return;
            const text = literal(node.value);
            if (typeof text === "string" && text.trim() && !ALLOWED_TEXT.includes(text.trim())) {
              context.report({ node, messageId: "text", data: { text } });
            }
          },
        };
      },
    },
  },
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
                'Use zod/mini (import * as z from "zod/mini"): full zod adds about 90 KB to the page (docs/PERFORMANCE.md).',
            },
          ],
        },
      ],
      "no-restricted-syntax": ["error", NO_PROCESS_ENV, NO_INNER_HTML],
    },
  },
  {
    files: ["src/**/*.tsx"],
    ignores: ["src/**/*.test.tsx"],
    plugins: { plotstead: textPlugin },
    rules: {
      "react/jsx-no-literals": [
        "warn",
        { noStrings: true, ignoreProps: true, allowedStrings: ALLOWED_TEXT },
      ],
      "plotstead/attribute-text": "warn",
    },
  },
  {
    // The single place allowed to render raw HTML (pre-paint scripts).
    files: ["src/components/inline-script.tsx"],
    rules: { "no-restricted-syntax": ["error", NO_PROCESS_ENV] },
  },
  {
    // Configuration entry points are the only places allowed to read process.env. The database
    // test setup reads TEST_DATABASE_URL and hands the run's database to the tests.
    files: ["src/server/config/**", "src/server/data/testing/**", "*.config.*", "scripts/**"],
    rules: { "no-restricted-syntax": ["error", NO_INNER_HTML] },
  },
  {
    // Only the data client talks to the driver (LLD-backend 1.1); everything else uses its types.
    files: ["src/**/*.ts"],
    ignores: ["src/server/data/client.ts"],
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
                'Use zod/mini (import * as z from "zod/mini"): full zod adds about 90 KB to the page (docs/PERFORMANCE.md).',
            },
            {
              name: "pg",
              message: "Only src/server/data/client.ts imports the driver (LLD-backend 1.1).",
            },
          ],
        },
      ],
    },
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
