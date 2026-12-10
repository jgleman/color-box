import { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { convert as convertRecord } from "./internal/convert.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Express a color in another space.
 *
 * Conversion goes through the CSS Color 4 space graph. `none` channels
 * convert as 0; a polar result whose hue is powerless gets a `none` hue.
 * Alpha is copied unchanged. Converting to the color's own space returns
 * `color` itself. The input is never modified.
 *
 * @param color - the color to convert
 * @param space - the target space id
 * @returns a color in `space`
 * @throws TypeError when `color` is not a `Color` or `space` is unknown
 * @throws RangeError when a converted channel is not finite
 *
 * @example
 * convert(new Color("#ff0000"), "oklch"); // oklch(0.62796 0.25768 29.23388)
 */
export function convert<Space extends ColorSpaceId>(
  color: Color,
  space: Space,
): Color<Space> {
  assertColor(color);
  const record = convertRecord(color, space);
  if (record === color) return color as Color<Space>;
  return new Color(space, record.coords, record.alpha);
}
