import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { inGamut as inGamutRecord } from "./internal/gamut.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Whether a color is inside the gamut of a space, allowing each channel to
 * be up to `epsilon` past its bounds. Unbounded spaces (xyz, lab, lch,
 * oklab, oklch) always return true; hsl and hwb are checked in srgb. `none`
 * counts as 0.
 *
 * @param color - the color to check
 * @param space - the space whose gamut is checked
 * @param epsilon - tolerance in channel units of the checked space; 0 for
 *   exact bounds. Omit for the library default (0.000075).
 * @throws TypeError when `color` is not a `Color` or `space` is unknown
 * @throws RangeError when `epsilon` is negative or not finite, or a
 *   conversion is not finite
 *
 * @example
 * inGamut(new Color("color(display-p3 1 0 0)"), "srgb"); // false
 */
export function inGamut(
  color: Color,
  space: ColorSpaceId,
  epsilon?: number,
): boolean {
  assertColor(color);
  return inGamutRecord(color, space, epsilon);
}
