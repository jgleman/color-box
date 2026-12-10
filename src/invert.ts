import { Color } from "./Color.js";
import { isColorValid } from "./isColorValid.js";
import type { RGBColor } from "./types.js";

/**
 *
 * @returns the negative color of the given color.
 */
export function invert(color: Color): Color {
  if (!isColorValid(color)) throw new Error("Invalid Color");
  const asRGB: RGBColor = { ...color.rgb };
  asRGB.r = 255 - color.rgb.r;
  asRGB.g = 255 - color.rgb.g;
  asRGB.b = 255 - color.rgb.b;
  return new Color(asRGB);
}
