import type { Color } from "./Color.js";
import { assertAmount, shiftChroma } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Lower a color's OKLCH chroma by `amount` / 100 * 0.4.
 *
 * The amount is absolute: 0.4 is the OKLCH chroma reference range, so
 * `desaturate(color, 10)` subtracts 0.04 from C (clamped to >= 0). A
 * negative amount saturates. The result is in the input's own space and is
 * not gamut-mapped. Alpha is kept.
 *
 * When the OKLCH hue is `none` the input is returned (see `saturate`). The
 * chroma reaching 0 keeps the stored hue; use `grayscale` to drop it.
 *
 * @param color - the color to desaturate
 * @param amount - percent of the 0.4 chroma reference; finite, may be
 *   negative
 * @returns `color` itself when the amount is 0, the hue is `none`, or the
 *   clamped chroma is unchanged, otherwise a new color in `color.space`
 * @throws TypeError when `color` is not a `Color` or `amount` is not a number
 * @throws RangeError when `amount` is NaN or infinite
 *
 * @example
 * desaturate(new Color("#336699"), 5); // a duller srgb color
 */
export function desaturate<C extends ColorSpaceId>(
  color: Color<C>,
  amount: number,
): Color<C> {
  assertColor(color);
  assertAmount(amount);
  return shiftChroma(color, -amount);
}
