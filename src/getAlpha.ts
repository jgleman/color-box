import type { Color } from "./Color.js";
import { assertColor } from "./internal/channelAccess.js";

/**
 * The alpha of a color.
 *
 * @returns 0 to 1, or `null` for `none`
 * @throws TypeError when `color` is not a `Color`
 *
 * @example
 * getAlpha(new Color("#ff000080")); // 0.50196...
 */
export function getAlpha(color: Color): number | null {
  assertColor(color, "getAlpha");
  return color.alpha;
}
