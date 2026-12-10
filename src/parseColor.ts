import { Color } from "./Color.js";
import { parseColor as parseColorRecord } from "./internal/parse/parseColor.js";

/**
 * Parse a CSS Color 4 color string without throwing on bad input.
 *
 * Accepts the same strings as `new Color(string)`.
 *
 * @returns the color, or `null` when the string is not a supported color
 * @throws TypeError when `input` is not a string
 */
export function parseColor(input: string): Color | null {
  if (typeof input !== "string") {
    throw new TypeError(`parseColor expects a string, got ${typeof input}`);
  }
  const record = parseColorRecord(input);
  if (record === null) return null;
  return new Color(record.space, record.coords, record.alpha);
}
