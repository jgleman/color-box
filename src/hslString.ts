import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { hslString as hslStringRecord } from "./internal/serialize.js";

/**
 * Write a color as an `hsl()` string, gamut-mapped to sRGB first.
 *
 * The hue is `none` for a gray (powerless hue); alpha is kept.
 *
 * @param color - the color to write
 * @returns the CSS string, e.g. `hsl(210 50% 40%)`
 * @throws TypeError when `color` is not a Color
 * @throws RangeError when a conversion is not finite
 * @example
 * hslString(new Color("hsl(210 50% 40%)")); // "hsl(210 50% 40%)"
 */
export function hslString(color: Color): string {
  assertColor(color);
  return hslStringRecord(color);
}
