import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { hexString as hexStringRecord } from "./internal/serialize.js";

/**
 * Write a color as a hex string, gamut-mapped to sRGB first.
 *
 * Writes `#rrggbb`, or `#rrggbbaa` when alpha is below 1. Alpha `none` is
 * treated as 1.
 *
 * @param color - the color to write
 * @returns lowercase hex, e.g. `#336699`
 * @throws TypeError when `color` is not a Color
 * @throws RangeError when a conversion is not finite
 * @example
 * hexString(new Color("srgb", [1, 0, 0], 0.5)); // "#ff000080"
 */
export function hexString(color: Color): string {
  assertColor(color);
  return hexStringRecord(color);
}
