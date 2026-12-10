import { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { toGamut as toGamutRecord } from "./internal/gamut.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Map a color into the gamut of a space, as CSS Color 4 §14.2 describes:
 * a binary search on OKLCH chroma that stops when the clipped result is
 * within one just-noticeable difference (deltaEOK 0.02). Every channel of
 * the result is within the space's bounds, and mapping a mapped color
 * changes nothing. The hue can shift by up to about three degrees.
 *
 * A color already in gamut is returned unchanged but for float noise; to an
 * unbounded space (xyz, lab, lch, oklab, oklch) `color` itself may be
 * returned. The input is never modified.
 *
 * @param color - the color to map
 * @param space - the target space; the result is expressed in it
 * @returns a color in `space`
 * @throws TypeError when `color` is not a `Color` or `space` is unknown
 * @throws RangeError when a conversion is not finite
 *
 * @example
 * toGamut(new Color("color(display-p3 0 1 0)"), "srgb"); // in srgb, 0-1
 */
export function toGamut<Space extends ColorSpaceId>(
  color: Color,
  space: Space,
): Color<Space> {
  assertColor(color);
  const record = toGamutRecord(color, space);
  if (record === color) return color as Color<Space>;
  return new Color(space, record.coords, record.alpha);
}
