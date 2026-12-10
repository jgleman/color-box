import type { Color } from "../Color.js";
import { COLOR_BRAND } from "./colorBrand.js";

/**
 * Guard for public functions: only colors built by a `Color` constructor are
 * accepted, so a plain `{ space, coords, alpha }` object (whose channels
 * nothing has validated) never reaches the conversion code.
 *
 * Checks the brand the constructor sets rather than `instanceof`, so colors
 * from any other 3.x copy of the package are accepted too.
 *
 * @throws TypeError when `value` is not a `Color`
 */
export function assertColor(
  value: unknown,
  name = "color",
): asserts value is Color {
  if (
    typeof value === "object" &&
    value !== null &&
    (value as { [COLOR_BRAND]?: unknown })[COLOR_BRAND] === true
  ) {
    return;
  }
  throw new TypeError(`${name} must be a Color`);
}
