import { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { relativeLuminance } from "./relativeLuminance.js";

// Luminance at which black and white have equal WCAG 2 contrast:
// (L + 0.05) / 0.05 = 1.05 / (L + 0.05) gives L of about 0.1791. At or above
// it, black reads better.
const BLACK_MIN_LUMINANCE = 0.1791;

/**
 * Black or white, whichever reads better on the given background.
 *
 * The background is gamut-mapped to sRGB first (see `relativeLuminance`).
 * Alpha is ignored: the choice describes the opaque underlying color, not a
 * composite over a backdrop.
 *
 * @param color - the background color
 * @returns a new black or white sRGB Color
 * @throws TypeError when `color` is not a Color
 * @throws RangeError when a conversion is not finite
 * @example
 * readableColor(new Color("#ffff00")); // black
 */
export function readableColor(color: Color): Color {
  assertColor(color);
  const isLight = relativeLuminance(color) >= BLACK_MIN_LUMINANCE;
  return isLight ? new Color("#000000") : new Color("#ffffff");
}
