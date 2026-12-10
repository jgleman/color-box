import type { Color } from "./Color.js";
import { isValidHex } from "./internal/isValidHex.js";

/**
 * Validates the color by checking that the internally computed hex value is
 * a valid 3, 4, 6 or 8 digit hexadecimal number (4 and 8 include alpha)
 */
export function isColorValid(color: Color): boolean {
  if (typeof color === "undefined") return false;

  return typeof color.hex === "string" && isValidHex(color.hex);
}
