import type { Color } from "./Color.js";
import { rotateHue } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

const SPLIT_COMPLEMENT_ANGLES = [150, 210] as const;

/**
 * The split-complement harmony: the color and the two neighbours of its
 * complement on the OKLCH hue wheel, in the order
 * `[color, hue + 150, hue + 210]` (the order 2.x used).
 *
 * Every result is in the input's own space and is not gamut-mapped. When
 * the OKLCH hue is `none` (a gray) there is nothing to rotate, so all three
 * elements are the input itself; a `Color` is immutable, so sharing the
 * instance is safe.
 *
 * @param color - the base color
 * @returns a tuple whose first element is `color` itself
 * @throws TypeError when `color` is not a `Color`
 *
 * @example
 * splitComplement(new Color("oklch", [0.5, 0.1, 100])).map((c) => c.coords[2]);
 * // [100, 250, 310]
 */
export function splitComplement<C extends ColorSpaceId>(
  color: Color<C>,
): [Color<C>, Color<C>, Color<C>] {
  assertColor(color);
  const [first, second] = SPLIT_COMPLEMENT_ANGLES;
  return [color, rotateHue(color, first), rotateHue(color, second)];
}
