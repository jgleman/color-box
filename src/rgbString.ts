import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { rgbString as rgbStringRecord } from "./internal/serialize.js";

/**
 * Write a color as an `rgb()` string, gamut-mapped to sRGB first.
 *
 * Channels are 0 to 255 at the default precision; alpha is kept.
 *
 * @param color - the color to write
 * @returns the CSS string, e.g. `rgb(51 102 153)`
 * @throws TypeError when `color` is not a Color
 * @throws RangeError when a conversion is not finite
 * @example
 * rgbString(new Color("#336699")); // "rgb(51 102 153)"
 */
export function rgbString(color: Color): string {
  assertColor(color);
  return rgbStringRecord(color);
}
