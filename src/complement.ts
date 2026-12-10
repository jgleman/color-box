import type { Color } from "./Color.js";
import { rotateHue } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

const COMPLEMENT_ANGLE = 180;

/**
 * The color opposite on the OKLCH hue wheel (hue + 180).
 *
 * The result is in the input's own space and is not gamut-mapped. When the
 * OKLCH hue is `none` (a gray) there is nothing to rotate and the input
 * itself is returned; a `Color` is immutable, so sharing the instance is
 * safe.
 *
 * @param color - the base color
 * @returns a color in `color.space`, or `color` itself for a gray
 * @throws TypeError when `color` is not a `Color`
 *
 * @example
 * complement(new Color("oklch", [0.5, 0.1, 30])).coords; // [0.5, 0.1, 210]
 */
export function complement<C extends ColorSpaceId>(color: Color<C>): Color<C> {
  assertColor(color);
  return rotateHue(color, COMPLEMENT_ANGLE);
}
