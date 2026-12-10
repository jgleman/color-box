import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { convert, noneAsZero } from "./internal/convert.js";
import type { Channel } from "./spaces/ColorSpace.js";

export interface EqualsOptions {
  /**
   * Compare approximately: both colors are converted to oklab and every
   * channel and alpha must differ by at most this much. A finite number,
   * 0 or more. Omit for exact comparison.
   */
  readonly epsilon?: number;
}

/** `none` alpha reads as opaque, as in `hexString`; `none` channels as 0. */
const NONE_ALPHA_AS = 1;

function sameChannel(a: Channel, b: Channel): boolean {
  // `===` rather than `Object.is`, so -0 equals 0. null only equals null.
  return a === b;
}

function isExactlyEqual(a: Color, b: Color): boolean {
  return (
    a.space === b.space &&
    sameChannel(a.coords[0], b.coords[0]) &&
    sameChannel(a.coords[1], b.coords[1]) &&
    sameChannel(a.coords[2], b.coords[2]) &&
    sameChannel(a.alpha, b.alpha)
  );
}

function checkEpsilon(epsilon: unknown): number {
  if (typeof epsilon !== "number") {
    throw new TypeError(`epsilon must be a number, got ${typeof epsilon}`);
  }
  if (!(Number.isFinite(epsilon) && epsilon >= 0)) {
    throw new RangeError(
      `epsilon must be a finite number >= 0, got ${epsilon}`,
    );
  }
  return epsilon;
}

function oklabWithAlpha(color: Color): [number, number, number, number] {
  const [l, a, b] = noneAsZero(convert(color, "oklab").coords);
  return [l, a, b, color.alpha ?? NONE_ALPHA_AS];
}

/**
 * Whether two colors are equal.
 *
 * Without options the comparison is exact: same space, same coordinates and
 * same alpha. `none` equals only `none` (never 0), and -0 equals 0. The
 * same color written in two spaces is not equal.
 *
 * With `{ epsilon }` both colors are converted to oklab (`none` channels as
 * 0, `none` alpha as 1) and every channel and alpha must be within
 * `epsilon`. Use `deltaEOK` for a single perceptual distance.
 *
 * The result is the same with `a` and `b` swapped.
 *
 * @param a - the first color
 * @param b - the second color
 * @param options - `epsilon` selects the approximate comparison
 * @throws TypeError when `a` or `b` is not a `Color`, or `epsilon` is not a
 *   number
 * @throws RangeError when `epsilon` is negative or not finite, or a
 *   conversion is not finite
 *
 * @example
 * equals(new Color("#f00"), new Color("hsl(0 100% 50%)")); // false
 * equals(new Color("#f00"), new Color("hsl(0 100% 50%)"), { epsilon: 1e-6 });
 * // true
 */
export function equals(a: Color, b: Color, options?: EqualsOptions): boolean {
  assertColor(a, "a");
  assertColor(b, "b");
  const epsilon = options?.epsilon;
  if (epsilon === undefined) return isExactlyEqual(a, b);

  const limit = checkEpsilon(epsilon);
  const left = oklabWithAlpha(a);
  const right = oklabWithAlpha(b);
  return left.every((value, i) => Math.abs(value - right[i]) <= limit);
}
