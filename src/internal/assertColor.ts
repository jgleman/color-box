import { Color } from "../Color.js";

/**
 * Guard for public functions: only real `Color` instances are accepted, so
 * a plain `{ space, coords, alpha }` object (whose channels nothing has
 * validated) never reaches the conversion code.
 *
 * @throws TypeError when `value` is not a `Color`
 */
export function assertColor(
  value: unknown,
  name = "color",
): asserts value is Color {
  if (value instanceof Color) return;
  throw new TypeError(`${name} must be a Color`);
}
