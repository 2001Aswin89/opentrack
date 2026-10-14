/**
 * Reads custom properties from a tokens stylesheet. Top-level `:root` blocks form the light
 * theme and top-level `.dark` blocks the dark theme; `@media` blocks are skipped, because
 * they only adjust theme-independent sizes and motion.
 */

export type TokenMap = Map<string, string>;

export type ThemeTokens = { light: TokenMap; dark: TokenMap };

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function readDeclarations(body: string, into: TokenMap): void {
  let depth = 0;
  let current = "";
  const flush = () => {
    const match = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(current);
    if (match?.[1] && match[2]) into.set(match[1], match[2].replace(/\s+/g, " "));
    current = "";
  };
  for (const char of body) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === ";" && depth === 0) flush();
    else current += char;
  }
  flush();
}

export function parseTokens(css: string): ThemeTokens {
  const source = stripComments(css);
  const light: TokenMap = new Map();
  const dark: TokenMap = new Map();

  let i = 0;
  while (i < source.length) {
    const open = source.indexOf("{", i);
    if (open === -1) break;
    const selector = source.slice(i, open).trim();

    let depth = 1;
    let close = open + 1;
    while (close < source.length && depth > 0) {
      if (source[close] === "{") depth++;
      if (source[close] === "}") depth--;
      close++;
    }
    const body = source.slice(open + 1, close - 1);

    if (selector === ":root") readDeclarations(body, light);
    else if (selector === ".dark") readDeclarations(body, dark);

    i = close;
  }
  return { light, dark };
}

export function isColorValue(value: string): boolean {
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(value.trim());
}
