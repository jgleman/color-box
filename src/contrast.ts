import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { relativeLuminance } from "./relativeLuminance.js";

// Flare term of the WCAG 2.2 contrast ratio,
// https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
const FLARE = 0.05;

/**
 * The WCAG 2 contrast ratio between two colors, from 1 (equal luminance) to
 * 21 (black and white). The order of the arguments does not matter.
 *
 * Colors are gamut-mapped to sRGB first (see `relativeLuminance`). Alpha is
 * ignored: the result describes the opaque underlying colors, not a
 * composite over a backdrop.
 *
 * @param color1 - the first color
 * @param color2 - the second color
 * @returns the ratio as a number, e.g. 4.5 for the AA threshold of 4.5:1
 * @throws TypeError when either argument is not a Color
 * @throws RangeError when a conversion is not finite
 * @example
 * contrast(new Color("#000000"), new Color("#ffffff")); // 21
 */
export function contrast(color1: Color, color2: Color): number {
  assertColor(color1, "color1");
  assertColor(color2, "color2");
  const lum1 = relativeLuminance(color1);
  const lum2 = relativeLuminance(color2);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + FLARE) / (darker + FLARE);
}
