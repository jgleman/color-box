import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { noneAsZero } from "./internal/convert.js";
import { srgbToLinear } from "./spaces/srgb.js";
import { toGamut } from "./toGamut.js";

// Coefficients from WCAG 2.2 "relative luminance",
// https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
const RED_WEIGHT = 0.2126;
const GREEN_WEIGHT = 0.7152;
const BLUE_WEIGHT = 0.0722;

/**
 * The WCAG 2 relative luminance of a color: 0 for black, 1 for white.
 *
 * The color is gamut-mapped to sRGB first, so a wide-gamut color gives the
 * luminance of the sRGB color a browser would show. Alpha is ignored: the
 * result describes the opaque underlying color, not a composite over a
 * backdrop. `none` channels count as 0.
 *
 * @param color - the color to measure
 * @returns the relative luminance, 0 to 1
 * @throws TypeError when `color` is not a Color
 * @throws RangeError when a conversion is not finite
 * @example
 * relativeLuminance(new Color("#00ff00")); // 0.7152
 */
export function relativeLuminance(color: Color): number {
  assertColor(color);
  const [red, green, blue] = noneAsZero(toGamut(color, "srgb").coords);
  return (
    RED_WEIGHT * srgbToLinear(red) +
    GREEN_WEIGHT * srgbToLinear(green) +
    BLUE_WEIGHT * srgbToLinear(blue)
  );
}
