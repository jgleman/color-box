import { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

const MIN_ALPHA = 0;
const MAX_ALPHA = 1;
const PERCENT_SCALE = 100;
// Plain decimal only: no exponent, sign other than a leading minus, or
// whitespace. A leading minus is allowed so "-1%" is a RangeError, not a
// TypeError.
const PERCENTAGE = /^(-?\d+(?:\.\d+)?|-?\.\d+)%$/;

function alphaFromPercentage(text: string): number {
  const match = PERCENTAGE.exec(text);
  if (match === null) {
    throw new TypeError(
      `Alpha string must look like "50%", got ${JSON.stringify(text)}`,
    );
  }
  return Number(match[1]) / PERCENT_SCALE;
}

function checkRange(alpha: number): number {
  // Written to also reject NaN.
  if (alpha >= MIN_ALPHA && alpha <= MAX_ALPHA) return alpha;
  throw new RangeError(
    `Alpha must be between ${MIN_ALPHA} and ${MAX_ALPHA}, got ${alpha}`,
  );
}

function toAlpha(alpha: unknown): number | null {
  if (alpha === null) return null;
  if (typeof alpha === "number") return checkRange(alpha);
  if (typeof alpha === "string") return checkRange(alphaFromPercentage(alpha));
  throw new TypeError(
    `Alpha must be a number, a percentage string or null, got ${typeof alpha}`,
  );
}

/**
 * Replace a color's alpha, keeping its space and coordinates.
 *
 * @param alpha - 0 to 1, a percentage string such as `"50%"` (0% to 100%),
 *   or `null` for `none`
 * @returns a new color, or `color` itself when the alpha is unchanged
 * @throws TypeError when `color` is not a `Color`, or `alpha` is not a
 *   number, a well-formed percentage string or `null`
 * @throws RangeError when `alpha` is outside the range, so `setAlpha(c, 50)`
 *   throws (use `"50%"` or `0.5`)
 *
 * @example
 * setAlpha(new Color("#ff0000"), "50%").alpha; // 0.5
 */
export function setAlpha<C extends ColorSpaceId>(
  color: Color<C>,
  alpha: number | `${number}%` | null,
): Color<C> {
  assertColor(color);
  const next = toAlpha(alpha);
  if (next === color.alpha) return color;
  return new Color(color.space, color.coords, next);
}
