// Source for a CSS <number>: optional sign, integer or decimal part, optional exponent.
// Exported as a string so callers can compose it into anchored patterns.
export const CSS_NUMBER = String.raw`[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?`;

const NUMBER_OR_PERCENTAGE = new RegExp(`^${CSS_NUMBER}%?$`, "i");

export function isNumberOrPercentage(value: string): boolean {
  return NUMBER_OR_PERCENTAGE.test(value);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Splits the arguments of a CSS color function such as `rgb(1 2 3 / 0.5)` into its parts,
 * accepting space, comma and slash separators.
 *
 * @returns the 3 channels plus an optional alpha, or null if there are not 3 or 4 parts
 */
export function splitColorArguments(colorFunction: string): string[] | null {
  const openParenIndex = colorFunction.indexOf("(");
  const inner = colorFunction.substring(
    openParenIndex + 1,
    colorFunction.length - 1,
  );
  const parts = inner
    .replaceAll("/", " ")
    .replaceAll(",", " ")
    .split(/\s+/)
    .filter(Boolean);
  return parts.length === 3 || parts.length === 4 ? parts : null;
}

/**
 * Parses a CSS alpha value (a number, or a percentage of 1), clamped to 0–1.
 *
 * @returns the alpha, or null if the value is not a number or percentage
 */
export function parseAlpha(value: string): number | null {
  if (!isNumberOrPercentage(value)) return null;
  const alpha = value.endsWith("%")
    ? parseFloat(value) / 100
    : parseFloat(value);
  return clamp(alpha, 0, 1);
}
