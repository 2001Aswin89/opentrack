/**
 * Category colours for labels and projects (docs/DESIGN.md section 3.5).
 *
 * This list is the only place colour names are defined. Their values live in
 * src/theme/tokens.css as --cat-<name>-fg, --cat-<name>-bg and --cat-<name>-dot;
 * a unit test fails if the two disagree.
 */
export const PALETTE = [
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
] as const;

export type PaletteColor = (typeof PALETTE)[number];

export type PalettePart = "fg" | "bg" | "dot";

export const DEFAULT_LABEL_COLOR: PaletteColor = "gray";

/** New projects take the next unused colour in this order (DESIGN.md 3.5). */
const PROJECT_ROTATION_START: PaletteColor = "blue";

const startIndex = PALETTE.indexOf(PROJECT_ROTATION_START);
const PROJECT_ROTATION: readonly PaletteColor[] = [
  ...PALETTE.slice(startIndex),
  ...PALETTE.slice(0, startIndex),
];

export function isPaletteColor(value: unknown): value is PaletteColor {
  return typeof value === "string" && (PALETTE as readonly string[]).includes(value);
}

/** Unknown names (for example from an older export) render as the label default. */
export function toPaletteColor(value: unknown): PaletteColor {
  return isPaletteColor(value) ? value : DEFAULT_LABEL_COLOR;
}

/** CSS reference to a palette token, for inline styles: `var(--cat-blue-fg)`. */
export function paletteVar(color: PaletteColor, part: PalettePart): string {
  return `var(--cat-${color}-${part})`;
}

/** The next colour for a new project, given the colours existing projects already use. */
export function nextProjectColor(used: readonly PaletteColor[]): PaletteColor {
  const unused = PROJECT_ROTATION.find((color) => !used.includes(color));
  if (unused) return unused;
  return PROJECT_ROTATION[used.length % PROJECT_ROTATION.length] ?? PROJECT_ROTATION_START;
}
