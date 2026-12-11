import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { type SerializeOptions, serialize } from "./internal/serialize.js";

export type { SerializeOptions };

/**
 * Write a color as a CSS color string in our modern syntax. `color.toString()`
 * and template literals give the default form; use this to pick a space or
 * precision.
 *
 * hsl and hwb colors outside sRGB are written as `color(srgb r g b)`
 * (losing `none` channels), because browsers treat `hsl()` and `hwb()` as
 * sRGB-only and would clamp them.
 *
 * @param options - `space` converts to that space first (default: the
 *   color's own space); `precision` is the maximum number of decimal places,
 *   0 to 100 or `Infinity` (default 5)
 * @returns the CSS string, e.g. `oklch(0.7 0.1 200)`
 * @throws TypeError when `color` is not a Color
 * @throws RangeError when `precision` is invalid, or a conversion is not finite
 * @example
 * formatColor(new Color("#336699"), { space: "srgb" }); // "rgb(51 102 153)"
 */
export function formatColor(color: Color, options?: SerializeOptions): string {
  assertColor(color);
  return serialize(color, options);
}
