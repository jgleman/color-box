import type { Color } from "./Color.js";
import { assertAmount, shiftLightness } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Raise a color's OKLCH lightness by `amount` / 100.
 *
 * The amount is absolute: `lighten(color, 10)` adds 0.10 to OKLCH L, which
 * is clamped to [0, 1]. A negative amount darkens. The result is in the
 * input's own space and is not gamut-mapped, so it can lie outside that
 * space's gamut (use `toGamut`). On a gray only lightness changes and the
 * hue stays `none`. Alpha is kept.
 *
 * @param color - the color to lighten
 * @param amount - percentage points of OKLCH lightness; finite, may be
 *   negative
 * @returns `color` itself when the amount is 0 or the clamped lightness is
 *   unchanged (for example lightening `oklch(1 0 none)`), otherwise a new color in `color.space`
 * @throws TypeError when `color` is not a `Color` or `amount` is not a number
 * @throws RangeError when `amount` is NaN or infinite
 *
 * @example
 * lighten(new Color("#336699"), 10); // a lighter srgb color
 */
export function lighten<C extends ColorSpaceId>(
  color: Color<C>,
  amount: number,
): Color<C> {
  assertColor(color);
  assertAmount(amount);
  return shiftLightness(color, amount);
}
