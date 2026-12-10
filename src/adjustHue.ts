import type { Color } from "./Color.js";
import { assertAmount, rotateHue } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Rotate a color's OKLCH hue by `degrees`.
 *
 * The new hue is normalised to [0, 360), so -360, 0, 360 and 720 all give
 * the same hue. The result is in the input's own space and is not
 * gamut-mapped. Alpha is kept.
 *
 * When the OKLCH hue is `none` (a gray) there is nothing to rotate and the
 * input is returned. A hue written explicitly on a zero-chroma oklch color
 * is rotated. Converting back to a polar space can make a hue powerless
 * there.
 *
 * @param color - the color to rotate
 * @param degrees - finite, may be negative or exceed 360
 * @returns `color` itself when `degrees` is 0 or the hue is `none`,
 *   otherwise a new color in `color.space`
 * @throws TypeError when `color` is not a `Color` or `degrees` is not a number
 * @throws RangeError when `degrees` is NaN or infinite
 *
 * @example
 * adjustHue(new Color("oklch", [0.5, 0.1, 120]), 30).coords; // [0.5, 0.1, 150]
 */
export function adjustHue<C extends ColorSpaceId>(
  color: Color<C>,
  degrees: number,
): Color<C> {
  assertColor(color);
  assertAmount(degrees, "degrees");
  return rotateHue(color, degrees);
}
