import type { Color } from "./Color.js";
import { adjustOklch } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Remove all colorfulness: OKLCH chroma becomes 0 and the hue `none`,
 * keeping lightness.
 *
 * The result is in the input's own space (a gray with equal r, g, b for
 * srgb) and alpha is kept. A hue written explicitly is not preserved.
 * Nothing is gamut-mapped.
 *
 * @param color - the color to gray out
 * @returns `color` itself when it is already C 0 with hue `none` in OKLCH,
 *   otherwise a new color in `color.space`
 * @throws TypeError when `color` is not a `Color`
 *
 * @example
 * grayscale(new Color("oklch", [0.5, 0.1, 120])).coords; // [0.5, 0, null]
 */
export function grayscale<C extends ColorSpaceId>(color: Color<C>): Color<C> {
  assertColor(color);
  return adjustOklch(color, (parts) => ({ ...parts, chroma: 0, hue: null }));
}
