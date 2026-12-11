import { Color } from "./Color.js";
import { contrast } from "./contrast.js";
import { assertColor } from "./internal/assertColor.js";

/**
 * Black or white, whichever has the higher WCAG 2 contrast with the given
 * background. On an exact tie, black.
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
  // Comparing the two ratios directly, rather than the background's
  // luminance against a rounded tie point (about 0.1791288), keeps colors
  // right next to the tie on the correct side.
  const black = new Color("#000000");
  const white = new Color("#ffffff");
  return contrast(color, black) >= contrast(color, white) ? black : white;
}
