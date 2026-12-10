import type { Color } from "./Color.js";
import { assertAmount, shiftChroma } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Raise a color's OKLCH chroma by `amount` / 100 * 0.4.
 *
 * The amount is absolute: 0.4 is the OKLCH chroma reference range, so
 * `saturate(color, 10)` adds 0.04 to C (clamped to >= 0). A negative amount
 * desaturates. The result is in the input's own space and is not
 * gamut-mapped. Alpha is kept.
 *
 * When the OKLCH hue is `none` (a gray, or an oklch color written with a
 * `none` hue) there is no direction to add chroma in, so the input is
 * returned. A hue written explicitly is used: `oklch(0.5 0 120)` becomes
 * C 0.04 at h 120. Converting back to a polar space can make a hue
 * powerless there.
 *
 * @param color - the color to saturate
 * @param amount - percent of the 0.4 chroma reference; finite, may be
 *   negative
 * @returns `color` itself when the amount is 0, the hue is `none`, or the
 *   clamped chroma is unchanged, otherwise a new color in `color.space`
 * @throws TypeError when `color` is not a `Color` or `amount` is not a number
 * @throws RangeError when `amount` is NaN or infinite
 *
 * @example
 * saturate(new Color("oklch", [0.5, 0, 120]), 10).coords; // [0.5, 0.04, 120]
 */
export function saturate<C extends ColorSpaceId>(
  color: Color<C>,
  amount: number,
): Color<C> {
  assertColor(color);
  assertAmount(amount);
  return shiftChroma(color, amount);
}
