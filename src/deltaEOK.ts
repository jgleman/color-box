import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { deltaEOK as deltaEOKRecords } from "./internal/gamut.js";

/**
 * The perceptual distance between two colors: the Euclidean distance in
 * oklab (CSS Color 4 §20.3). Both are converted to oklab first, `none`
 * counts as 0 and alpha is ignored. About 0.02 is one just-noticeable
 * difference.
 *
 * @param a - the first color
 * @param b - the second color
 * @returns a distance, 0 or more; symmetric in `a` and `b`
 * @throws TypeError when `a` or `b` is not a `Color`
 * @throws RangeError when a conversion is not finite
 *
 * @example
 * deltaEOK(new Color("#ff0000"), new Color("#ff0101")); // about 0.0003
 */
export function deltaEOK(a: Color, b: Color): number {
  assertColor(a, "a");
  assertColor(b, "b");
  return deltaEOKRecords(a, b);
}
