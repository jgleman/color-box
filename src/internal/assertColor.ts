import type { Color } from "../Color.js";
import { COLOR_BRAND } from "./colorBrand.js";

/**
 * Guard for public functions: a plain `{ space, coords, alpha }` object
 * (whose channels nothing has validated) passed by mistake is rejected
 * instead of reaching the conversion code.
 *
 * Checks the brand on `Color.prototype` rather than `instanceof`, so colors
 * from any other 3.x copy of the package are accepted too. It catches
 * mistakes, not forgery: the brand is a public `Symbol.for` key, so an object
 * that sets it, or inherits from `Color.prototype` without running the
 * constructor, also passes. Such an object usually fails later with a less
 * clear error, but not always: `getAlpha` returns `undefined` for it and
 * `equals` returns false.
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
